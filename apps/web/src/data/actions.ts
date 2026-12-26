import {
  buildMermaMovement,
  buildSaleCancellation,
  buildSaleFromQuote,
  calculateAverageCost,
  calculateQuoteLine,
  clientSchema,
  defaultConfig,
  evaluateClientStage,
  evaluateStockAlerts,
  isStockIn,
  loyaltyDiscountRate,
  selectLotsFefo,
  stockFromMovements,
  sumQuoteTotals,
  validateManualDiscountForRole,
  buildCommunicationHandoff,
  buildManualCommunicationLog,
  canAccessModule,
  canSendToClient,
  renderTemplate,
  type ChannelPreference,
  type Client,
  type ClientFormInput,
  type CommunicationChannel,
  type CommunicationLog,
  type HandoffPlan,
  type ClientStage,
  type Config,
  type Interaction,
  type InteractionType,
  type Lot,
  type Movement,
  type MovementReason,
  type MovementType,
  type PaymentMethod,
  type Quote,
  type QuoteLine,
  type QuoteStatus,
  type Role,
  type Sale,
  type Sku,
  type StockAlert,
} from '@amaristo/domain';
import { db, type ConfigRecord } from './db';
import { ensureDemoSeed, repositories } from './repositories';
import { notifyLowStock, sendQuoteWhatsApp, sendSaleWhatsApp } from './whatsappApi';
import { buildItemsSummary, formatSolesFromCents, mapApiStatusToLogStatus } from './whatsappFormat';
import { assertCanSendWhatsApp, buildQuoteWhatsAppMessage, buildSaleWhatsAppMessage } from './whatsappDirect';

function now(): string {
  return new Date().toISOString();
}

export function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function computeClientStage(clientId: string, referenceDate = now()): Promise<ClientStage> {
  const [sales, quotes] = await Promise.all([db.sales.toArray(), db.quotes.toArray()]);
  const purchaseDates = sales
    .filter((s) => s.clientId === clientId && s.status === 'Confirmada')
    .map((s) => s.soldAt);
  const quoteCount = quotes.filter((q) => q.clientId === clientId).length;
  return evaluateClientStage({ purchaseDates, quoteCount, referenceDate });
}

export async function saveClient(
  input: ClientFormInput & { id?: string; notes?: string; active?: boolean },
  role: Role,
): Promise<Client> {
  const parsed = clientSchema.parse(input);
  const existing = input.id ? await db.clients.get(input.id) : undefined;
  const timestamp = now();
  const record: Client = {
    id: existing?.id ?? makeId('cli'),
    ...parsed,
    notes: input.notes,
    active: input.active ?? existing?.active ?? true,
    stage: existing?.stage ?? 'Prospecto',
    loyaltyLevel: existing?.loyaltyLevel ?? 'Corona Bronce',
    createdAt: existing?.createdAt ?? timestamp,
    updatedAt: timestamp,
    lastPurchaseAt: existing?.lastPurchaseAt,
    lastContactAt: existing?.lastContactAt,
    nextFollowUpAt: existing?.nextFollowUpAt,
  };
  record.stage = await computeClientStage(record.id, timestamp);
  const interaction: Interaction = {
    id: makeId('int'),
    clientId: record.id,
    date: timestamp,
    type: existing ? 'Nota' : 'Alta',
    note: existing ? 'Ficha actualizada' : 'Alta de cliente',
    automatic: true,
    createdByRole: role,
  };
  await db.transaction('rw', db.clients, db.interactions, async () => {
    await db.clients.put(record);
    await db.interactions.put(interaction);
  });
  return record;
}

export async function addInteraction(params: {
  clientId: string;
  type: InteractionType;
  note: string;
  nextFollowUpAt?: string;
  role: Role;
}): Promise<Interaction> {
  if (!params.note.trim()) throw new Error('La nota es obligatoria');
  const timestamp = now();
  const interaction: Interaction = {
    id: makeId('int'),
    clientId: params.clientId,
    date: timestamp,
    type: params.type,
    note: params.note.trim(),
    nextFollowUpAt: params.nextFollowUpAt,
    automatic: false,
    createdByRole: params.role,
  };
  await db.transaction('rw', db.interactions, db.clients, async () => {
    await db.interactions.put(interaction);
    const client = await db.clients.get(params.clientId);
    if (client) {
      await db.clients.put({
        ...client,
        lastContactAt: timestamp,
        nextFollowUpAt: params.nextFollowUpAt ?? client.nextFollowUpAt,
        updatedAt: timestamp,
      });
    }
  });
  return interaction;
}

export async function recomputeAllClients(referenceDate = now()): Promise<void> {
  const clients = await db.clients.toArray();
  await db.transaction('rw', db.clients, db.sales, db.quotes, async () => {
    for (const client of clients) {
      const stage = await computeClientStage(client.id, referenceDate);
      if (stage !== client.stage) await db.clients.put({ ...client, stage, updatedAt: referenceDate });
    }
  });
}

export async function registerInventoryMovement(params: {
  skuId: string;
  type: 'Entrada por compra' | 'Devolución de cliente' | 'Ajuste positivo' | 'Ajuste negativo' | 'Devolución a proveedor' | 'Merma';
  quantity: number;
  unitCostSoles: number;
  reason: MovementReason;
  document: string;
  note?: string;
  user: string;
  lotCode?: string;
  expiresAt?: string;
}): Promise<Movement> {
  const { skuId, type, quantity, unitCostSoles, reason, document, user, note, lotCode, expiresAt } = params;
  if (!Number.isInteger(quantity) || quantity <= 0) throw new Error('La cantidad debe ser un entero mayor a cero');
  if (unitCostSoles < 0) throw new Error('El costo no puede ser negativo');
  if (type === 'Merma' && !note?.trim()) throw new Error('La nota es obligatoria para registrar una merma');
  const unitCostCents = Math.round(unitCostSoles * 100);
  const isIn = isStockIn(type);

  const movementId = makeId('mov');
  await db.transaction('rw', db.movements, db.skus, db.lots, async () => {
    const sku = await db.skus.get(skuId);
    if (!sku) throw new Error('SKU no encontrado');
    const movements = await db.movements.where('skuId').equals(skuId).toArray();
    const lotList = await db.lots.where('skuId').equals(skuId).toArray();
    const currentStock = stockFromMovements(movements, skuId);
    let updatedSku: Sku = sku;

    if (isIn) {
      if (reason === 'Compra') {
        const avg = calculateAverageCost(currentStock, sku.averageCostCents, quantity, unitCostCents);
        updatedSku = { ...sku, averageCostCents: avg };
        await db.skus.put(updatedSku);
      }
      const existingLot = lotList.find((l) => l.code === (lotCode || 'L-DEFAULT'));
      const targetLot: Lot = existingLot
        ? { ...existingLot, quantity: existingLot.quantity + quantity }
        : {
            id: makeId('lot'),
            skuId,
            code: lotCode || 'L-DEFAULT',
            expiresAt,
            quantity,
            createdAt: now(),
          };
      await db.lots.put(targetLot);
      await db.movements.put({
        id: movementId,
        date: now(),
        skuId,
        lotId: targetLot.id,
        type: type as MovementType,
        quantity,
        unitCostCents: reason === 'Compra' ? unitCostCents : updatedSku.averageCostCents,
        reason,
        document,
        user,
        note,
      });
    } else {
      if (currentStock < quantity) throw new Error(`Stock insuficiente: hay ${currentStock} y se solicitan ${quantity}`);
      const selected = selectLotsFefo(lotList, quantity, now());
      for (const pick of selected) {
        const full = lotList.find((l) => l.id === pick.id);
        if (full) await db.lots.put({ ...full, quantity: Math.max(0, full.quantity - pick.quantity) });
      }
      if (type === 'Merma') {
        const movement = buildMermaMovement({
          skuId,
          quantity,
          unitCostCents: sku.averageCostCents,
          reason: reason as 'Rotura' | 'Vencimiento' | 'Faltante' | 'Defecto' | 'Degustación',
          note: note ?? '',
          document,
          date: now(),
          user,
          id: movementId,
        });
        await db.movements.put({ ...movement, lotId: selected[0]?.id });
      } else {
        const movement: Movement = {
          id: movementId,
          date: now(),
          skuId,
          lotId: selected[0]?.id,
          type: type as MovementType,
          quantity,
          unitCostCents: updatedSku.averageCostCents,
          reason,
          document,
          user,
          note,
        };
        await db.movements.put(movement);
      }
    }
  });

  const saved = await db.movements.get(movementId);
  if (!saved) throw new Error('No se pudo registrar el movimiento');
  await checkAndNotifyLowStock({ skuId, source: type, movementId: saved.id, requestedBy: user });
  return saved;
}

export interface QuoteDraftLine {
  skuId: string;
  quantity: number;
  manualRate?: number;
}

export async function createQuote(params: {
  clientId: string;
  seller: string;
  sellerRole: Role;
  lines: QuoteDraftLine[];
  status?: 'Borrador' | 'Enviada';
  notes?: string;
}): Promise<Quote> {
  const config = (await repositories.config.get()) ?? defaultConfig();
  const client = await repositories.clients.getById(params.clientId);
  if (!client) throw new Error('Cliente no encontrado');
  if (params.lines.length === 0) throw new Error('La cotización debe tener al menos una línea');
  const skus = await db.skus.toArray();
  const products = await db.products.toArray();
  const productById = new Map(products.map((p) => [p.id, p]));
  const loyaltyRate = loyaltyDiscountRate(client.loyaltyLevel, config.loyaltyLevels);
  const timestamp = now();
  const validUntil = new Date(new Date(timestamp).getTime() + config.quoteValidityDays * 86400000).toISOString();

  const lines: QuoteLine[] = params.lines.map((draft, index) => {
    const sku = skus.find((s) => s.id === draft.skuId);
    if (!sku) throw new Error('SKU no encontrado');
    const manualRate = draft.manualRate ?? 0;
    validateManualDiscountForRole(params.sellerRole, manualRate, config);
    const calc = calculateQuoteLine({
      unitListPriceCents: sku.priceCents,
      quantity: draft.quantity,
      unitCostWithoutIgvCents: sku.averageCostCents,
      loyaltyRate,
      manualRate,
      maxManualRate: params.sellerRole === 'Administrador' ? 1 : config.manualDiscountMaxSeller,
      igvRate: config.igvRate,
      tiers: config.volumeDiscountTiers,
    });
    return {
      id: `ql_${Date.now()}_${index}`,
      skuId: sku.id,
      code: sku.code,
      productName: productById.get(sku.productId)?.name ?? 'Producto',
      presentation: `${sku.presentation} / ${sku.variant}`,
      quantity: draft.quantity,
      unitListPriceCents: sku.priceCents,
      unitCostCents: sku.averageCostCents,
      volumeRate: calc.volumeRate,
      loyaltyRate: calc.loyaltyRate,
      manualRate: calc.manualRate,
      lineTotalCents: calc.lineTotalCents,
      lineBaseCents: calc.lineBaseCents,
      lineIgvCents: calc.lineIgvCents,
      lineCostCents: calc.lineCostCents,
      marginRate: calc.marginRate,
    };
  });

  const totals = sumQuoteTotals(
    lines.map((l) => ({
      grossCents: Math.round(l.unitListPriceCents * l.quantity),
      lineTotalCents: l.lineTotalCents,
      lineBaseCents: l.lineBaseCents,
      lineIgvCents: l.lineIgvCents,
      lineCostCents: l.lineCostCents,
    })),
  );
  const quoteCount = await db.quotes.count();
  const quote: Quote = {
    id: makeId('quote'),
    number: `C-${String(quoteCount + 1).padStart(5, '0')}`,
    clientId: client.id,
    clientName: client.tradeName,
    clientLoyaltyLevel: client.loyaltyLevel,
    status: params.status ?? 'Borrador',
    issuedAt: timestamp,
    validUntil,
    seller: params.seller,
    sellerRole: params.sellerRole,
    lines,
    appliedRules: {
      volumeRate: lines[0].volumeRate,
      loyaltyRate,
      manualRate: Math.max(...lines.map((l) => l.manualRate)),
    },
    totals: {
      subtotalCents: totals.subtotalCents,
      discountCents: totals.discountCents,
      totalCents: totals.totalCents,
      baseCents: totals.baseCents,
      igvCents: totals.igvCents,
      costCents: totals.costCents,
      marginRate: totals.marginRate,
    },
    requiresAdminApproval: lines.some((l) => l.marginRate < config.lineMarginMin) ||
      (params.sellerRole !== 'Administrador' && lines.some((l) => l.manualRate > config.manualDiscountMaxSeller)),
    notes: params.notes,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  await db.quotes.put(quote);
  return quote;
}

export async function updateQuoteStatus(params: {
  quoteId: string;
  status: QuoteStatus;
  role: Role;
  rejectReason?: string;
}): Promise<Quote> {
  const quote = await db.quotes.get(params.quoteId);
  if (!quote) throw new Error('Cotización no encontrada');
  if (params.status === 'Aprobada' && quote.requiresAdminApproval && params.role !== 'Administrador') {
    throw new Error('El descuento requiere aprobación de Administrador');
  }
  const timestamp = now();
  const updated: Quote = {
    ...quote,
    status: params.status,
    rejectReason: params.rejectReason,
    updatedAt: timestamp,
  };
  const interaction: Interaction = {
    id: makeId('int'),
    clientId: quote.clientId,
    date: timestamp,
    type: params.status === 'Aprobada' ? 'Aprobación' : params.status === 'Rechazada' ? 'Rechazo' : 'Cotización',
    note: `Cotización ${quote.number}: ${params.status}${params.rejectReason ? ` (${params.rejectReason})` : ''}`,
    automatic: true,
    createdByRole: params.role,
  };
  await db.transaction('rw', db.quotes, db.interactions, async () => {
    await db.quotes.put(updated);
    await db.interactions.put(interaction);
  });
  return updated;
}

export async function expireOldQuotes(referenceDate = now()): Promise<number> {
  const quotes = await db.quotes.where('status').anyOf(['Borrador', 'Enviada', 'Aprobada']).toArray();
  const expired = quotes.filter((q) => q.validUntil < referenceDate);
  if (expired.length === 0) return 0;
  await db.transaction('rw', db.quotes, async () => {
    for (const q of expired) await db.quotes.put({ ...q, status: 'Vencida', updatedAt: referenceDate });
  });
  return expired.length;
}

export async function convertQuoteToSale(params: {
  quoteId: string;
  paymentMethod: PaymentMethod;
  user: string;
  role: Role;
}): Promise<Sale> {
  const [quote, skus, lots, movements, salesCount] = await Promise.all([
    db.quotes.get(params.quoteId),
    db.skus.toArray(),
    db.lots.toArray(),
    db.movements.toArray(),
    db.sales.count(),
  ]);
  if (!quote) throw new Error('Cotización no encontrada');
  const config = (await repositories.config.get()) ?? defaultConfig();
  const saleNumber = `V-${String(salesCount + 1).padStart(5, '0')}`;
  const result = buildSaleFromQuote({
    quote,
    skus,
    lots,
    movements,
    config,
    saleId: makeId('sale'),
    saleNumber,
    soldAt: now(),
    paymentMethod: params.paymentMethod,
    user: params.user,
  });

  const interaction: Interaction = {
    id: makeId('int'),
    clientId: quote.clientId,
    date: now(),
    type: 'Venta',
    note: `Venta ${saleNumber} desde cotización ${quote.number}`,
    automatic: true,
    createdByRole: params.role,
  };

  await db.transaction('rw', db.sales, db.quotes, db.movements, db.lots, db.interactions, async () => {
    await db.sales.put(result.sale);
    await db.quotes.put({ ...quote, status: 'Convertida', updatedAt: now() });
    for (const movement of result.movements) await db.movements.put(movement);
    for (const change of result.lotStockChanges) {
      if (!change.lotId) continue;
      const lot = await db.lots.get(change.lotId);
      if (lot) await db.lots.put({ ...lot, quantity: Math.max(0, lot.quantity + change.delta) });
    }
    await db.interactions.put(interaction);
  });
  await recomputeAllClients();
  for (const movement of result.movements) {
    await checkAndNotifyLowStock({ skuId: movement.skuId, source: 'Venta', movementId: movement.id, requestedBy: params.user });
  }
  return result.sale;
}

export async function cancelSale(params: { saleId: string; user: string; role: Role }): Promise<Sale> {
  const [sale, salesCount] = await Promise.all([
    db.sales.get(params.saleId),
    db.sales.count(),
  ]);
  if (!sale) throw new Error('Venta no encontrada');
  const document = `AN-${String(salesCount + 1).padStart(5, '0')}`;
  const result = buildSaleCancellation({
    sale,
    saleId: makeId('sale_cancel'),
    cancelledAt: now(),
    user: params.user,
    document,
  });
  const interaction: Interaction = {
    id: makeId('int'),
    clientId: sale.clientId,
    date: now(),
    type: 'Anulación',
    note: `Anulación de venta ${sale.number}`,
    automatic: true,
    createdByRole: params.role,
  };
  await db.transaction('rw', db.sales, db.movements, db.interactions, async () => {
    await db.sales.put(result.sale);
    for (const movement of result.movements) await db.movements.put(movement);
    await db.interactions.put(interaction);
  });
  await recomputeAllClients();
  for (const movement of result.movements) {
    await checkAndNotifyLowStock({ skuId: movement.skuId, source: 'Anulación de venta', movementId: movement.id, requestedBy: params.user });
  }
  return result.sale;
}

export async function saveConfig(config: Config): Promise<void> {
  await db.config.put({ id: 'default', ...config } as ConfigRecord);
}

export async function resetDemoData(): Promise<void> {
  await ensureDemoSeed(true);
}

export async function getStockAlerts(config: Config): Promise<{ alerts: StockAlert[]; stockBySku: Record<string, number> }> {
  const [skus, movements, lots, sales] = await Promise.all([
    db.skus.toArray(),
    db.movements.toArray(),
    db.lots.toArray(),
    db.sales.toArray(),
  ]);
  const stockBySku: Record<string, number> = {};
  const alerts: StockAlert[] = [];
  const today = now();
  const expiryLimit = new Date(new Date(today).getTime() + config.expirySoonDays * 86400000).toISOString();

  for (const sku of skus) {
    const stock = stockFromMovements(movements, sku.id);
    stockBySku[sku.id] = stock;
    const skuSales = sales
      .filter((s) => s.status === 'Confirmada' && s.lines.some((l) => l.skuId === sku.id))
      .sort((a, b) => b.soldAt.localeCompare(a.soldAt));
    const lastSale = skuSales[0]?.soldAt;
    const daysWithoutSales = lastSale
      ? Math.floor((new Date(today).getTime() - new Date(lastSale).getTime()) / 86400000)
      : 999;
    const windowStart = new Date(new Date(today).getTime() - 30 * 86400000).toISOString();
    const units30d = skuSales
      .filter((s) => s.soldAt >= windowStart)
      .flatMap((s) => s.lines)
      .filter((l) => l.skuId === sku.id)
      .reduce((acc, l) => acc + l.quantity, 0);
    const expiringLotsCount = lots.filter(
      (l) => l.skuId === sku.id && l.quantity > 0 && l.expiresAt && l.expiresAt <= expiryLimit,
    ).length;
    alerts.push(
      ...evaluateStockAlerts({
        skuId: sku.id,
        code: sku.code,
        stock,
        minStock: sku.minStock,
        dailyAverageSales: units30d / 30,
        replenishmentDays: config.replenishmentDays,
        safetyStockDays: config.safetyStockDays,
        daysWithoutSales,
        expiringLotsCount,
        unitsPerPack: sku.unitsPerPack,
      }),
    );
  }
  return { alerts, stockBySku };
}

export async function updateClientChannels(params: {
  clientId: string;
  contactConsent: boolean;
  channels: ChannelPreference[];
  preferredChannel?: CommunicationChannel;
  socialHandle?: string;
  role: Role;
}): Promise<Client> {
  if (!canAccessModule(params.role, 'communications')) {
    throw new Error('Tu rol no puede gestionar canales de comunicación');
  }
  const client = await db.clients.get(params.clientId);
  if (!client) throw new Error('Cliente no encontrado');
  const updated: Client = {
    ...client,
    contactConsent: params.contactConsent,
    channels: params.channels,
    preferredChannel: params.preferredChannel,
    socialHandle: params.socialHandle,
    updatedAt: now(),
  };
  await db.clients.put(updated);
  return updated;
}

export interface CommunicationInput {
  clientId: string;
  channel: CommunicationChannel;
  recipient?: string;
  templateId?: string;
  message?: string;
  subject?: string;
  quoteId?: string;
  saleId?: string;
  note?: string;
}

export interface CommunicationResult {
  log: CommunicationLog;
  handoff: HandoffPlan;
}

export async function registerCommunication(
  input: CommunicationInput,
  user: string,
  role: Role,
): Promise<CommunicationResult> {
  if (!canAccessModule(role, 'communications')) {
    throw new Error('Tu rol no puede registrar comunicaciones');
  }
  const [client, templates, quotes] = await Promise.all([
    db.clients.get(input.clientId),
    repositories.communications.listTemplates(),
    input.quoteId ? db.quotes.get(input.quoteId) : Promise.resolve(undefined),
  ]);
  if (!client) throw new Error('Cliente no encontrado');
  const consent = canSendToClient(client, input.channel);
  if (!consent.allowed) throw new Error(consent.reason);

  const template = input.templateId ? templates.find((t) => t.id === input.templateId) : undefined;
  const message = template
    ? renderTemplate(template.body, {
        cliente: client.tradeName,
        vendedor: client.seller,
        cotizacion: quotes?.number,
        total: quotes ? formatTotal(quotes.totals.totalCents) : undefined,
        vigencia: quotes ? quotes.validUntil.slice(0, 10) : undefined,
      })
    : input.message?.trim();
  if (!message) throw new Error('Selecciona una plantilla o escribe un mensaje');

  const recipient = input.recipient?.trim()
    || (input.channel === 'Email'
      ? client.channels?.find((p) => p.channel === 'Email')?.handle ?? ''
      : input.channel === 'WhatsApp' || input.channel === 'SMS' || input.channel === 'Telefono'
        ? client.phone
        : client.channels?.find((p) => p.channel === input.channel)?.handle ?? client.socialHandle ?? '');
  if (!recipient && input.channel !== 'Instagram' && input.channel !== 'Facebook' && input.channel !== 'TikTok') {
    throw new Error('Ingresa el destinatario para este canal');
  }

  const handoff = buildCommunicationHandoff({ channel: input.channel, recipient, message, subject: input.subject });
  const log = buildManualCommunicationLog({
    client,
    channel: input.channel,
    message,
    subject: input.subject,
    templateId: template?.id,
    quoteId: input.quoteId,
    saleId: input.saleId,
    user,
    role,
    provider: handoff.provider,
    date: now(),
    id: makeId('com'),
  });
  log.recipient = recipient;
  if (input.note) log.note = input.note;
  await repositories.communications.saveLog(log);
  await repositories.clients.saveInteraction({
    id: makeId('int'),
    clientId: client.id,
    date: log.date,
    type: input.channel === 'Telefono' ? 'Llamada' : 'Mensaje',
    note: `Comunicación por ${log.channel}: ${message.slice(0, 160)}${message.length > 160 ? '…' : ''}`,
    automatic: false,
    createdByRole: role,
  });
  return { log, handoff };
}

function formatTotal(cents: number): string {
  return `S/ ${(cents / 100).toFixed(2)}`;
}

async function saveWhatsAppLog(params: {
  kind: 'quote' | 'sale' | 'stock_alert';
  to: string;
  clientId?: string;
  clientName?: string;
  quoteId?: string;
  saleId?: string;
  skuId?: string;
  productName?: string;
  code?: string;
  subject: string;
  message: string;
  status: CommunicationLog['status'];
  user: string;
  role: Role;
  externalId?: string;
  error?: string;
}): Promise<CommunicationLog> {
  const log: CommunicationLog = {
    id: makeId('com'),
    date: now(),
    clientId: params.clientId ?? '',
    clientName: params.clientName ?? '',
    channel: 'WhatsApp',
    kind: params.kind,
    subject: params.subject,
    message: params.message,
    recipient: params.to,
    status: params.status,
    quoteId: params.quoteId,
    saleId: params.saleId,
    skuId: params.skuId,
    productName: params.productName,
    user: params.user,
    role: params.role,
    provider: 'WhatsApp Cloud API',
    externalId: params.externalId,
    error: params.error,
    note: params.error ? `Error: ${params.error}` : undefined,
  };
  await repositories.communications.saveLog(log);
  return log;
}

export async function sendQuoteByWhatsApp(params: { quoteId: string; role: Role }): Promise<CommunicationLog> {
  if (!canAccessModule(params.role, 'quote')) throw new Error('Tu rol no puede enviar cotizaciones');
  const quote = await db.quotes.get(params.quoteId);
  if (!quote) throw new Error('Cotización no encontrada');
  const client = await db.clients.get(quote.clientId);
  if (!client) throw new Error('Cliente no encontrado para esta cotización');
  assertCanSendWhatsApp(client);

  const itemsSummary = buildItemsSummary(quote.lines);
  try {
    const result = await sendQuoteWhatsApp({
      to: client.phone,
      clientName: client.tradeName,
      quoteNumber: quote.number,
      quoteId: quote.id,
      clientId: client.id,
      issuedAt: quote.issuedAt,
      validUntil: quote.validUntil,
      totalSoles: formatSolesFromCents(quote.totals.totalCents),
      subtotalSoles: formatSolesFromCents(quote.totals.subtotalCents),
      discountSoles: formatSolesFromCents(quote.totals.discountCents),
      itemsSummary,
      lines: quote.lines.map((l) => ({ productName: l.productName, presentation: l.presentation, quantity: l.quantity, lineTotalCents: l.lineTotalCents })),
      requestedBy: params.role,
    });
    const message = buildQuoteWhatsAppMessage(quote, client);
    const log = await saveWhatsAppLog({
      kind: 'quote', to: result.to ?? client.phone, clientId: client.id, clientName: client.tradeName,
      quoteId: quote.id, subject: `Cotización ${quote.number}`, message,
      status: mapApiStatusToLogStatus(result), user: params.role, role: params.role,
      externalId: result.messageId, error: result.error,
    });
    if (result.ok) {
      await db.interactions.put({
        id: makeId('int'), clientId: client.id, date: now(), type: 'Envío',
        note: `Cotización ${quote.number} enviada por WhatsApp`, automatic: true, createdByRole: params.role,
      });
    }
    return log;
  } catch (e) {
    const error = e instanceof Error ? e.message : 'Error al enviar por WhatsApp';
    return saveWhatsAppLog({
      kind: 'quote', to: client.phone, clientId: client.id, clientName: client.tradeName,
      quoteId: quote.id, subject: `Cotización ${quote.number}`,
      message: `Cotización ${quote.number} - ${formatTotal(quote.totals.totalCents)}`,
      status: 'Fallido', user: params.role, role: params.role, error,
    });
  }
}

export async function sendSaleByWhatsApp(params: { saleId: string; role: Role }): Promise<CommunicationLog> {
  if (!canAccessModule(params.role, 'sales')) throw new Error('Tu rol no puede compartir ventas');
  const sale = await db.sales.get(params.saleId);
  if (!sale) throw new Error('Venta no encontrada');
  if (sale.status !== 'Confirmada') throw new Error('Solo se pueden compartir ventas confirmadas');
  const client = await db.clients.get(sale.clientId);
  if (!client) throw new Error('Cliente no encontrado para esta venta');
  assertCanSendWhatsApp(client);

  const itemsSummary = buildItemsSummary(sale.lines);
  try {
    const result = await sendSaleWhatsApp({
      to: client.phone,
      clientName: client.tradeName,
      saleNumber: sale.number,
      saleId: sale.id,
      clientId: client.id,
      soldAt: sale.soldAt,
      totalSoles: formatSolesFromCents(sale.totalCents),
      paymentMethod: sale.paymentMethod,
      status: sale.status,
      itemsSummary,
      lines: sale.lines.map((l) => ({ productName: l.productName, presentation: l.presentation, quantity: l.quantity, lineTotalCents: l.lineTotalCents })),
      requestedBy: params.role,
    });
    const message = buildSaleWhatsAppMessage(sale, client);
    return saveWhatsAppLog({
      kind: 'sale', to: result.to ?? client.phone, clientId: client.id, clientName: client.tradeName,
      saleId: sale.id, subject: `Venta ${sale.number}`, message,
      status: mapApiStatusToLogStatus(result), user: params.role, role: params.role,
      externalId: result.messageId, error: result.error,
    });
  } catch (e) {
    const error = e instanceof Error ? e.message : 'Error al enviar por WhatsApp';
    return saveWhatsAppLog({
      kind: 'sale', to: client.phone, clientId: client.id, clientName: client.tradeName,
      saleId: sale.id, subject: `Venta ${sale.number}`,
      message: `Venta ${sale.number} - ${formatTotal(sale.totalCents)}`,
      status: 'Fallido', user: params.role, role: params.role, error,
    });
  }
}

export async function registerWhatsAppDeepLink(params: {
  kind: 'quote' | 'sale';
  clientId: string;
  quoteId?: string;
  saleId?: string;
  subject: string;
  message: string;
  recipient: string;
  provider: string;
  role: Role;
}): Promise<CommunicationLog> {
  const client = await db.clients.get(params.clientId);
  if (!client) throw new Error('Cliente no encontrado');
  const log = buildManualCommunicationLog({
    client,
    channel: 'WhatsApp',
    message: params.message,
    subject: params.subject,
    quoteId: params.quoteId,
    saleId: params.saleId,
    user: params.role,
    role: params.role,
    provider: params.provider,
    date: now(),
    id: makeId('com'),
  });
  log.kind = params.kind;
  log.recipient = params.recipient;
  await repositories.communications.saveLog(log);
  await repositories.clients.saveInteraction({
    id: makeId('int'),
    clientId: client.id,
    date: log.date,
    type: 'Envío',
    note: `${params.subject} preparada por WhatsApp`,
    automatic: false,
    createdByRole: params.role,
  });
  return log;
}

export async function checkAndNotifyLowStock(params: {
  skuId: string;
  source?: string;
  movementId?: string;
  requestedBy: string;
}): Promise<void> {
  const [sku, product, movements, config, sales] = await Promise.all([
    db.skus.get(params.skuId),
    db.products.toArray(),
    db.movements.where('skuId').equals(params.skuId).toArray(),
    repositories.config.get(),
    db.sales.toArray(),
  ]);
  if (!sku) return;
  const productName = product.find((p) => p.id === sku.productId)?.name ?? 'Producto';
  const stock = stockFromMovements(movements, sku.id);
  const cfg = config ?? defaultConfig();
  const units30d = sales
    .filter((s) => s.status === 'Confirmada' && s.lines.some((l) => l.skuId === sku.id))
    .flatMap((s) => s.lines)
    .filter((l) => l.skuId === sku.id)
    .reduce((acc, l) => acc + l.quantity, 0);
  const reorderPoint = Math.ceil((units30d / 30) * (cfg.replenishmentDays + cfg.safetyStockDays));
  const suggestedQty = stock <= sku.minStock
    ? Math.max(sku.optimalStock, reorderPoint, sku.minStock * 2) - stock
    : undefined;

  const message = [
    'ALERTA DE INVENTARIO - COMERCIAL AMARISTO',
    `Producto: ${productName}`, `Código: ${sku.code}`,
    `Stock actual: ${stock}`, `Stock mínimo: ${sku.minStock}`,
    typeof suggestedQty === 'number' ? `Cantidad sugerida de reposición: ${suggestedQty}` : null,
  ].filter((l) => l !== null).join('\n');

  try {
    const result = await notifyLowStock({
      productId: sku.productId,
      skuId: sku.id,
      code: sku.code,
      productName,
      stock,
      minStock: sku.minStock,
      suggestedQty: suggestedQty !== undefined ? Math.max(0, suggestedQty) : undefined,
      source: params.source,
      movementId: params.movementId,
      requestedBy: params.requestedBy,
    });
    if (result.action === 'sent' || result.action === 'failed') {
      await saveWhatsAppLog({
        kind: 'stock_alert', to: result.to ?? '', clientName: 'Administrador',
        skuId: sku.id, productName, code: sku.code,
        subject: `Alerta stock bajo: ${sku.code}`, message,
        status: mapApiStatusToLogStatus(result), user: params.requestedBy,
        role: 'Administrador', externalId: result.messageId, error: result.error,
      });
    }
  } catch (e) {
    await saveWhatsAppLog({
      kind: 'stock_alert', to: '', clientName: 'Administrador',
      skuId: sku.id, productName, code: sku.code,
      subject: `Alerta stock bajo: ${sku.code}`, message,
      status: 'Fallido', user: params.requestedBy, role: 'Administrador',
      error: e instanceof Error ? e.message : 'Error al notificar stock bajo',
    });
  }
}
