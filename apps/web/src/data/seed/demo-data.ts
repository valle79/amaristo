import type {
  Client,
  ClientStage,
  CommunicationLog,
  MessageTemplate,
  ClientType,
  Interaction,
  Lot,
  Movement,
  MovementReason,
  Product,
  Quote,
  QuoteLine,
  Sale,
  SaleLine,
  Sku,
} from '@amaristo/domain';
import {
  DEFAULT_TEMPLATES,
  LOYALTY_LEVELS,
  calculateQuoteLine,
  evaluateClientStage,
  resolveLoyaltyLevel,
  stockFromMovements,
} from '@amaristo/domain';
import catalog from './catalogo.json';

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(20261222);
const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length)];
const between = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1));
const isoAt = (date: Date) => date.toISOString();

const DISTRICTS = ['Lima', 'Miraflores', 'Surco', 'San Isidro', 'La Victoria', 'Ate', 'Callao', 'Jesus Maria', 'Lince', 'Breña', 'Pueblo Libre', 'San Miguel'];
const SELLERS = ['Williams', 'Rosa', 'Carlos'];
const CLIENT_TYPES: ClientType[] = ['Bodega', 'Minimarket', 'Licorería', 'Bar', 'Restaurante', 'Discoteca', 'Eventos'];
const MERMA_REASONS: MovementReason[] = ['Rotura', 'Vencimiento', 'Faltante', 'Defecto', 'Degustación'];
const BUSINESS_NAMES = ['La Esquina', 'Don Pepe', 'El Reformado', 'San Jorge', 'Los Amigos', 'La Cava', 'Bodega Central', 'El Tío', ' Nuevo Horizonte', 'Don Luis', 'La Palmera', 'El Paladar', 'Casa Grande', 'El Rincón', 'Mar & Sierra', 'Punto de Encuentro', 'La Aurora', 'El Farol', 'Buen Vecino', 'Sabor Criollo'];

export interface DemoDataset {
  products: Product[];
  skus: Sku[];
  lots: Lot[];
  movements: Movement[];
  clients: Client[];
  interactions: Interaction[];
  quotes: Quote[];
  sales: Sale[];
  templates: MessageTemplate[];
  communications: CommunicationLog[];
}

function buildClients(reference: Date): Client[] {
  const clients: Client[] = [];
  const interactions: Interaction[] = [];
  for (let i = 0; i < 60; i++) {
    const id = `cli_${String(i + 1).padStart(3, '0')}`;
    const isRuc = i % 3 === 0;
    const doc = isRuc ? `20${String(100000000 + i * 137).slice(0, 9)}` : String(10000000 + i * 997);
    const created = new Date(reference);
    created.setMonth(created.getMonth() - between(1, 20));
    clients.push({
      id,
      reasonName: `${pick(BUSINESS_NAMES).trim()} ${pick(['E.I.R.L.', 'S.A.C.', 'S.A.'])}`,
      tradeName: `${pick(BUSINESS_NAMES).trim()} ${i + 1}`,
      documentType: isRuc ? 'RUC' : 'DNI',
      documentNumber: doc,
      type: CLIENT_TYPES[i % CLIENT_TYPES.length],
      contactName: `Contacto ${i + 1}`,
      phone: `9${String(10000000 + i * 7919).slice(0, 8)}`,
      district: DISTRICTS[i % DISTRICTS.length],
      seller: SELLERS[i % SELLERS.length],
      contactConsent: true,
      preferredChannel: 'WhatsApp',
      channels: [
        { channel: 'WhatsApp', optedIn: true },
        { channel: 'Email', optedIn: isRuc },
        { channel: 'Instagram', optedIn: i % 5 === 0 },
        { channel: 'Facebook', optedIn: i % 7 === 0 },
        { channel: 'SMS', optedIn: i % 4 === 0 },
        { channel: 'Telefono', optedIn: true },
      ],
      stage: 'Prospecto',
      loyaltyLevel: 'Corona Bronce',
      active: true,
      createdAt: isoAt(created),
      updatedAt: isoAt(created),
    });
    interactions.push({
      id: `int_alta_${id}`,
      clientId: id,
      date: isoAt(created),
      type: 'Alta',
      note: 'Alta de cliente en datos demo',
      automatic: true,
      createdByRole: 'Administrador',
    });
  }
  return clients;
}

function monthDate(reference: Date, monthsAgo: number, day: number): Date {
  const d = new Date(reference);
  d.setDate(1);
  d.setMonth(d.getMonth() - monthsAgo);
  d.setDate(Math.min(day, 28));
  d.setHours(12, 0, 0, 0);
  return d;
}

function salesWeight(month: Date): number {
  const calendarMonth = month.getMonth() + 1;
  if (calendarMonth === 7 || calendarMonth === 12) return 3;
  return 2;
}

export function generateDemoData(referenceDate = new Date()): DemoDataset {
  const products = catalog.products as Product[];
  const catalogSkus = catalog.skus as Sku[];
  const movements: Movement[] = [];
  const lots: Lot[] = [];
  const sales: Sale[] = [];
  const quotes: Quote[] = [];
  const interactions: Interaction[] = [];
  const clients = buildClients(referenceDate);

  const skus = catalogSkus.map((sku) => ({ ...sku }));
  const skuById = new Map(skus.map((s) => [s.id, s]));
  const productById = new Map(products.map((p) => [p.id, p]));
  const activeSkus = skus.slice(0, 120);

  activeSkus.forEach((sku, index) => {
    const initialQty = sku.code.endsWith('001') ? 8 : between(20, 120);
    const entryDate = isoAt(new Date(referenceDate.getTime() - 400 * 86400000));
    const lotId = `lot_${sku.id}`;
    const expiring = index % 25 === 0;
    const expires = new Date(referenceDate);
    expires.setDate(expires.getDate() + (expiring ? 15 : 180 + between(0, 200)));
    lots.push({
      id: lotId,
      skuId: sku.id,
      code: `L-${sku.code}-1`,
      expiresAt: isoAt(expires),
      quantity: initialQty,
      createdAt: entryDate,
    });
    movements.push({
      id: `mov_ini_${sku.id}`,
      date: entryDate,
      skuId: sku.id,
      lotId,
      type: 'Entrada por compra',
      quantity: initialQty,
      unitCostCents: sku.averageCostCents,
      reason: 'Compra',
      document: `C-000${index + 1}`,
      user: 'Almacén',
    });
  });

  let saleSeq = 0;
  let quoteSeq = 0;
  let movementSeq = 0;
  for (let monthsAgo = 11; monthsAgo >= 0; monthsAgo--) {
    const month = monthDate(referenceDate, monthsAgo, 15);
    const weight = salesWeight(month);
    const salesInMonth = 10 * weight;
    for (let i = 0; i < salesInMonth; i++) {
      const day = between(1, 28);
      const soldAtDate = monthDate(referenceDate, monthsAgo, day);
      const soldAt = isoAt(soldAtDate);
      const client = clients[(saleSeq * 7 + monthsAgo) % clients.length];
      const lineCount = between(1, 3);
      const lines: SaleLine[] = [];
      for (let j = 0; j < lineCount; j++) {
        const sku = pick(activeSkus);
        const available = stockFromMovements(movements, sku.id);
        const qty = Math.min(available, between(2, 14));
        if (qty <= 0) continue;
        const grossCents = sku.priceCents * qty;
        const baseCents = Math.round(grossCents / 1.18);
        const lineTotalCents = grossCents;
        lines.push({
          id: `sl_${saleSeq}_${j}`,
          skuId: sku.id,
          code: sku.code,
          productName: productById.get(sku.productId)?.name ?? 'Producto',
          presentation: `${sku.presentation} / ${sku.variant}`,
          quantity: qty,
          unitPriceCents: sku.priceCents,
          unitCostCents: sku.averageCostCents,
          lineTotalCents,
          lineBaseCents: baseCents,
          lineCostCents: sku.averageCostCents * qty,
        });
        movements.push({
          id: `mov_v_${saleSeq}_${j}`,
          date: soldAt,
          skuId: sku.id,
          type: 'Venta',
          quantity: qty,
          unitCostCents: sku.averageCostCents,
          reason: 'Venta',
          document: `V-${String(saleSeq + 1).padStart(5, '0')}`,
          user: client.seller,
        });
        movementSeq += 1;
      }
      if (lines.length === 0) continue;
      saleSeq += 1;
      const totalCents = lines.reduce((a, l) => a + l.lineTotalCents, 0);
      const baseCents = lines.reduce((a, l) => a + l.lineBaseCents, 0);
      const costCents = lines.reduce((a, l) => a + l.lineCostCents, 0);
      const number = `V-${String(saleSeq).padStart(5, '0')}`;
      sales.push({
        id: `sale_${saleSeq}`,
        number,
        clientId: client.id,
        clientName: client.tradeName,
        status: 'Confirmada',
        soldAt,
        paymentMethod: pick(['Efectivo', 'Transferencia', 'Yape/Plin', 'Tarjeta']),
        seller: client.seller,
        sellerRole: 'Vendedor',
        lines,
        subtotalCents: totalCents,
        discountCents: 0,
        totalCents,
        baseCents,
        igvCents: totalCents - baseCents,
        costCents,
        marginRate: baseCents === 0 ? 0 : (baseCents - costCents) / baseCents,
        createdAt: soldAt,
      });
      interactions.push({
        id: `int_v_${saleSeq}`,
        clientId: client.id,
        date: soldAt,
        type: 'Venta',
        note: `Venta ${number}`,
        automatic: true,
        createdByRole: 'Vendedor',
      });
    }

    const quotesInMonth = 4;
    for (let q = 0; q < quotesInMonth; q++) {
      quoteSeq += 1;
      const client = clients[(quoteSeq * 11 + monthsAgo) % clients.length];
      const sku = pick(activeSkus);
      const qty = between(6, 30);
      const loyaltyLevel = resolveLoyaltyLevel(0).name;
      const calc = calculateQuoteLine({
        unitListPriceCents: sku.priceCents,
        quantity: qty,
        unitCostWithoutIgvCents: sku.averageCostCents,
        loyaltyRate: 0,
        manualRate: 0,
      });
      const line: QuoteLine = {
        id: `ql_${quoteSeq}`,
        skuId: sku.id,
        code: sku.code,
        productName: productById.get(sku.productId)?.name ?? 'Producto',
        presentation: `${sku.presentation} / ${sku.variant}`,
        quantity: qty,
        unitListPriceCents: sku.priceCents,
        unitCostCents: sku.averageCostCents,
        volumeRate: calc.volumeRate,
        loyaltyRate: 0,
        manualRate: 0,
        lineTotalCents: calc.lineTotalCents,
        lineBaseCents: calc.lineBaseCents,
        lineIgvCents: calc.lineIgvCents,
        lineCostCents: calc.lineCostCents,
        marginRate: calc.marginRate,
      };
      const statuses: Quote['status'][] = ['Borrador', 'Enviada', 'Aprobada', 'Convertida', 'Rechazada', 'Vencida'];
      const status = statuses[Math.min(statuses.length - 1, Math.floor(rand() * statuses.length))];
      const issuedAt = isoAt(monthDate(referenceDate, monthsAgo, between(1, 28)));
      const validUntil = isoAt(new Date(new Date(issuedAt).getTime() + 7 * 86400000));
      quotes.push({
        id: `quote_${quoteSeq}`,
        number: `C-${String(quoteSeq).padStart(5, '0')}`,
        clientId: client.id,
        clientName: client.tradeName,
        clientLoyaltyLevel: loyaltyLevel,
        status,
        issuedAt,
        validUntil,
        seller: client.seller,
        sellerRole: 'Vendedor',
        lines: [line],
        appliedRules: { volumeRate: calc.volumeRate, loyaltyRate: 0, manualRate: 0 },
        totals: {
          subtotalCents: calc.grossCents,
          discountCents: calc.grossCents - calc.lineTotalCents,
          totalCents: calc.lineTotalCents,
          baseCents: calc.lineBaseCents,
          igvCents: calc.lineIgvCents,
          costCents: calc.lineCostCents,
          marginRate: calc.marginRate,
        },
        requiresAdminApproval: calc.belowMinimumMargin,
        createdAt: issuedAt,
        updatedAt: issuedAt,
      });
    }
  }

  const mermaSkus = activeSkus.slice(0, 25);
  mermaSkus.forEach((sku, i) => {
    const available = stockFromMovements(movements, sku.id);
    const qty = Math.min(available, between(1, 4));
    if (qty <= 0) return;
    const date = isoAt(new Date(referenceDate.getTime() - between(1, 60) * 86400000));
    movementSeq += 1;
    movements.push({
      id: `mov_merma_${i + 1}`,
      date,
      skuId: sku.id,
      type: 'Merma',
      quantity: qty,
      unitCostCents: sku.averageCostCents,
      reason: MERMA_REASONS[i % MERMA_REASONS.length],
      document: `M-${String(i + 1).padStart(4, '0')}`,
      user: 'Almacén',
      note: 'Merma registrada en datos demo',
    });
  });

  for (const client of clients) {
    const purchaseDates = sales
      .filter((s) => s.clientId === client.id && s.status === 'Confirmada')
      .map((s) => s.soldAt);
    const quoteCount = quotes.filter((q) => q.clientId === client.id).length;
    client.stage = evaluateClientStage({ purchaseDates, quoteCount, referenceDate: referenceDate.toISOString() });
    const net = sales
      .filter((s) => s.clientId === client.id && s.status === 'Confirmada' && s.soldAt >= new Date(referenceDate.getFullYear() - 1, referenceDate.getMonth(), referenceDate.getDate()).toISOString())
      .reduce((acc, s) => acc + s.baseCents, 0);
    client.loyaltyLevel = resolveLoyaltyLevel(net, LOYALTY_LEVELS).name;
    client.lastPurchaseAt = purchaseDates.length ? purchaseDates[purchaseDates.length - 1] : undefined;
    if (client.stage === 'En riesgo' || client.stage === 'Inactivo') {
      client.nextFollowUpAt = isoAt(new Date(referenceDate.getTime() + 2 * 86400000));
    }
  }

  const templates: MessageTemplate[] = DEFAULT_TEMPLATES.map((t) => ({ ...t }));
  const communications: CommunicationLog[] = [];
  const clientsById = new Map(clients.map((c) => [c.id, c]));
  const recentQuotes = quotes
    .filter((q) => q.status === 'Enviada' || q.status === 'Aprobada' || q.status === 'Convertida')
    .slice(0, 24);
  recentQuotes.forEach((quote, i) => {
    const client = clientsById.get(quote.clientId);
    if (!client) return;
    const channel = i % 6 === 5 && client.channels?.some((p) => p.channel === 'Instagram' && p.optedIn)
      ? 'Instagram'
      : i % 4 === 3 && client.channels?.some((p) => p.channel === 'Email' && p.optedIn)
        ? 'Email'
        : 'WhatsApp';
    const template = templates.find((t) => t.channel === channel) ?? templates[0];
    const message = `Hola ${client.tradeName}, de parte de ${client.seller} de Comercial Amaristo. Cotización ${quote.number} por S/ ${(quote.totals.totalCents / 100).toFixed(2)}, válida hasta ${quote.validUntil.slice(0, 10)}.`;
    communications.push({
      id: `com_${String(i + 1).padStart(3, '0')}`,
      date: quote.issuedAt,
      clientId: client.id,
      clientName: client.tradeName,
      channel,
      templateId: template.id,
      subject: channel === 'Email' ? `Cotización ${quote.number} · Comercial Amaristo` : undefined,
      message,
      recipient: channel === 'Email' ? '' : channel === 'Instagram' ? '' : client.phone,
      status: channel === 'Instagram' ? 'Pendiente de integración' : 'Enviado (manual)',
      quoteId: quote.id,
      user: client.seller,
      role: 'Vendedor',
      provider: template.channel === 'Instagram' ? 'Instagram (pendiente de API)' : `${channel} (enlace manual)`,
    });
  });

  return { products, skus, lots, movements, clients, interactions, quotes, sales, templates, communications };
}
