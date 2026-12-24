import type { Client, Interaction } from '../entities/client';
import type { Lot, Movement, Sku } from '../entities/inventory';
import type { Quote } from '../entities/quote';
import type { Sale } from '../entities/sale';
import { calculateAverageCost, stockFromMovements } from '../rules/inventory';
import { calculateMarginRate } from '../rules/pricing';
import { solesToCents } from '../value-objects/money';

export interface DashboardIndicators {
  ventasNetasCents: number;
  ventasNetasPreviousCents: number;
  margenBrutoCents: number;
  margenBrutoRate: number;
  ticketPromedioCents: number;
  mermasCents: number;
  mermasRate: number;
  stockValueCents: number;
  agotados: number;
  bajoMinimo: number;
  porVencer: number;
  clientesNuevos: number;
  clientesEnRiesgo: number;
  clientesInactivos: number;
  cotizacionesEnviadas: number;
  cotizacionesConvertidas: number;
  topProductos: Array<{ skuId: string; code: string; units: number; solesCents: number }>;
  mermasPorMotivo: Array<{ reason: string; solesCents: number; units: number }>;
  categoriaVentas: Array<{ category: string; solesCents: number }>;
}

export interface DashboardInput {
  sales: Sale[];
  movements: Movement[];
  skus: Sku[];
  products: Array<{ id: string; category: string }>;
  lots: Lot[];
  clients: Client[];
  quotes: Quote[];
  from: string;
  to: string;
  previousFrom: string;
  previousTo: string;
  expirySoonDays: number;
}

function inRange(date: string, from: string, to: string): boolean {
  return date >= from && date <= to;
}

export function calculateDashboardIndicators(input: DashboardInput): DashboardIndicators {
  const { sales, movements, skus, products, lots, clients, quotes, from, to, previousFrom, previousTo } = input;

  const confirmed = sales.filter((s) => s.status === 'Confirmada' && inRange(s.soldAt, from, to));
  const previousConfirmed = sales.filter((s) => s.status === 'Confirmada' && inRange(s.soldAt, previousFrom, previousTo));
  const ventasNetasCents = confirmed.reduce((acc, s) => acc + s.baseCents, 0);
  const ventasNetasPreviousCents = previousConfirmed.reduce((acc, s) => acc + s.baseCents, 0);
  const costCents = confirmed.reduce((acc, s) => acc + s.costCents, 0);
  const margenBrutoCents = ventasNetasCents - costCents;
  const ticketPromedioCents = confirmed.length === 0 ? 0 : Math.round(ventasNetasCents / confirmed.length);

  const skuById = new Map(skus.map((s) => [s.id, s]));
  const productById = new Map(products.map((p) => [p.id, p]));

  const topMap = new Map<string, { skuId: string; code: string; units: number; solesCents: number }>();
  const categoriaMap = new Map<string, number>();
  for (const sale of confirmed) {
    for (const line of sale.lines) {
      const entry = topMap.get(line.skuId) ?? { skuId: line.skuId, code: line.code, units: 0, solesCents: 0 };
      entry.units += line.quantity;
      entry.solesCents += line.lineBaseCents;
      topMap.set(line.skuId, entry);
      const sku = skuById.get(line.skuId);
      const category = sku ? productById.get(sku.productId)?.category ?? 'Sin categoría' : 'Sin categoría';
      categoriaMap.set(category, (categoriaMap.get(category) ?? 0) + line.lineBaseCents);
    }
  }

  const periodMermas = movements.filter((m) => m.type === 'Merma' && inRange(m.date, from, to));
  const mermasCents = periodMermas.reduce((acc, m) => acc + Math.round(m.quantity * m.unitCostCents), 0);
  const mermasMap = new Map<string, { reason: string; solesCents: number; units: number }>();
  for (const m of periodMermas) {
    const entry = mermasMap.get(m.reason) ?? { reason: m.reason, solesCents: 0, units: 0 };
    entry.solesCents += Math.round(m.quantity * m.unitCostCents);
    entry.units += m.quantity;
    mermasMap.set(m.reason, entry);
  }

  let stockValueCents = 0;
  let agotados = 0;
  let bajoMinimo = 0;
  for (const sku of skus) {
    const stock = stockFromMovements(movements, sku.id);
    stockValueCents += Math.round(stock * sku.averageCostCents);
    if (stock === 0) agotados += 1;
    else if (stock <= sku.minStock) bajoMinimo += 1;
  }

  const expiryLimit = new Date(input.to);
  expiryLimit.setDate(expiryLimit.getDate() + input.expirySoonDays);
  const porVencer = lots.filter(
    (l) => l.quantity > 0 && l.expiresAt && new Date(l.expiresAt) <= expiryLimit,
  ).length;

  const periodQuotes = quotes.filter((q) => inRange(q.issuedAt, from, to));
  const activeClients = clients.filter((c) => c.active);

  return {
    ventasNetasCents,
    ventasNetasPreviousCents,
    margenBrutoCents,
    margenBrutoRate: calculateMarginRate(ventasNetasCents, costCents),
    ticketPromedioCents,
    mermasCents,
    mermasRate: ventasNetasCents === 0 ? 0 : mermasCents / ventasNetasCents,
    stockValueCents,
    agotados,
    bajoMinimo,
    porVencer,
    clientesNuevos: activeClients.filter((c) => inRange(c.createdAt, from, to)).length,
    clientesEnRiesgo: activeClients.filter((c) => c.stage === 'En riesgo').length,
    clientesInactivos: activeClients.filter((c) => c.stage === 'Inactivo').length,
    cotizacionesEnviadas: periodQuotes.filter((q) => q.status === 'Enviada').length,
    cotizacionesConvertidas: periodQuotes.filter((q) => q.status === 'Convertida' || q.status === 'Aprobada').length,
    topProductos: [...topMap.values()].sort((a, b) => b.solesCents - a.solesCents).slice(0, 10),
    mermasPorMotivo: [...mermasMap.values()].sort((a, b) => b.solesCents - a.solesCents),
    categoriaVentas: [...categoriaMap.entries()]
      .map(([category, solesCents]) => ({ category, solesCents }))
      .sort((a, b) => b.solesCents - a.solesCents),
  };
}

export function netPurchasesLast12Months(sales: Sale[], clientId: string, referenceDate: string): number {
  const from = new Date(referenceDate);
  from.setFullYear(from.getFullYear() - 1);
  return sales
    .filter((s) => s.clientId === clientId && s.status === 'Confirmada' && s.soldAt >= from.toISOString())
    .reduce((acc, s) => acc + s.baseCents, 0);
}

export function averageCostAfterMovements(
  sku: Sku,
  movements: Movement[],
): number {
  const ordered = movements
    .filter((m) => m.skuId === sku.id)
    .sort((a, b) => a.date.localeCompare(b.date));
  let stock = 0;
  let cost = sku.averageCostCents;
  for (const m of ordered) {
    if (m.type === 'Entrada por compra') {
      cost = calculateAverageCost(stock, cost, m.quantity, m.unitCostCents);
      stock += m.quantity;
    } else if (m.type === 'Venta' || m.type === 'Merma' || m.type === 'Ajuste negativo' || m.type === 'Devolución a proveedor') {
      stock = Math.max(0, stock - m.quantity);
    } else if (m.type === 'Anulación de venta' || m.type === 'Ajuste positivo' || m.type === 'Devolución de cliente') {
      stock += m.quantity;
    }
  }
  return cost;
}

export function clientPurchaseDates(sales: Sale[], clientId: string): string[] {
  return sales
    .filter((s) => s.clientId === clientId && s.status === 'Confirmada')
    .map((s) => s.soldAt)
    .sort((a, b) => a.localeCompare(b));
}

export function buildAutomaticInteraction(params: {
  clientId: string;
  date: string;
  type: Interaction['type'];
  note: string;
  role: Interaction['createdByRole'];
  id: string;
}): Interaction {
  const { role, ...rest } = params;
  return { ...rest, createdByRole: role, automatic: true };
}

export function parseSoles(value: string): number {
  return solesToCents(Number(value));
}
