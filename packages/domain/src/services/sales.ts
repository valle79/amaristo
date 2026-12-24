import type { Lot, Movement, Sku } from '../entities/inventory';
import type { Quote } from '../entities/quote';
import type { Sale, SaleLine } from '../entities/sale';
import type { Config } from '../rules/config';
import { isStockIn, selectLotsFefo } from '../rules/inventory';
import { validateStockAvailability } from '../rules/commercial';
import { calculateMarginRate, sumQuoteTotals } from '../rules/pricing';
import type { Cents } from '../value-objects/money';

export interface StockChange {
  lotId?: string;
  delta: number;
}

export interface SaleConversionResult {
  sale: Sale;
  movements: Movement[];
  lotStockChanges: StockChange[];
}

export function buildSaleFromQuote(params: {
  quote: Quote;
  skus: Sku[];
  lots: Lot[];
  movements: Movement[];
  config: Config;
  saleId: string;
  saleNumber: string;
  soldAt: string;
  paymentMethod: Sale['paymentMethod'];
  user: string;
}): SaleConversionResult {
  const { quote, skus, lots, movements, saleId, saleNumber, soldAt, paymentMethod, user } = params;

  if (quote.status !== 'Aprobada') {
    throw new Error('Solo se puede convertir una cotización aprobada');
  }

  const saleLines: SaleLine[] = [];
  const newMovements: Movement[] = [];
  const lotStockChanges: StockChange[] = [];

  for (const line of quote.lines) {
    const sku = skus.find((s) => s.id === line.skuId);
    if (!sku || !sku.active) throw new Error(`SKU no disponible: ${line.code}`);
    const availability = validateStockAvailability({
      skuId: sku.id,
      requested: line.quantity,
      movements,
      lots,
      referenceDate: soldAt,
    });
    if (!availability.ok) {
      const expired = availability.expiredStock > 0 ? ` (${availability.expiredStock} unidades vencidas bloqueadas)` : '';
      throw new Error(
        `Stock vigente insuficiente para ${sku.code}: disponible ${availability.sellableStock}, solicitado ${line.quantity}${expired}`,
      );
    }

    const selectedLots = selectLotsFefo(lots.filter((l) => l.skuId === sku.id), line.quantity, soldAt);
    const unitPriceCents = Math.round(line.lineTotalCents / line.quantity);
    const unitCostCents = sku.averageCostCents;

    saleLines.push({
      id: `${saleId}_${line.id}`,
      skuId: sku.id,
      code: sku.code,
      productName: line.productName,
      presentation: line.presentation,
      quantity: line.quantity,
      unitPriceCents,
      unitCostCents,
      lineTotalCents: line.lineTotalCents,
      lineBaseCents: line.lineBaseCents,
      lineCostCents: Math.round(unitCostCents * line.quantity),
    });

    let remaining = line.quantity;
    for (const lot of selectedLots) {
      lotStockChanges.push({ lotId: lot.id, delta: -lot.quantity });
      newMovements.push({
        id: `${saleId}_mov_${newMovements.length + 1}`,
        date: soldAt,
        skuId: sku.id,
        lotId: lot.id,
        type: 'Venta',
        quantity: lot.quantity,
        unitCostCents,
        reason: 'Venta',
        document: saleNumber,
        user,
      });
      remaining -= lot.quantity;
    }
    if (remaining !== 0) throw new Error('No se pudo distribuir el stock en lotes');
  }

  const totals = sumQuoteTotals(saleLines.map((l) => ({
    grossCents: Math.round(l.unitPriceCents * l.quantity),
    lineTotalCents: l.lineTotalCents,
    lineBaseCents: l.lineBaseCents,
    lineIgvCents: l.lineTotalCents - l.lineBaseCents,
    lineCostCents: l.lineCostCents,
  })));

  const sale: Sale = {
    id: saleId,
    number: saleNumber,
    quoteId: quote.id,
    clientId: quote.clientId,
    clientName: quote.clientName,
    status: 'Confirmada',
    soldAt,
    paymentMethod,
    seller: quote.seller,
    sellerRole: quote.sellerRole,
    lines: saleLines,
    subtotalCents: totals.subtotalCents,
    discountCents: totals.discountCents,
    totalCents: totals.totalCents,
    baseCents: totals.baseCents,
    igvCents: totals.igvCents,
    costCents: totals.costCents,
    marginRate: calculateMarginRate(totals.baseCents, totals.costCents),
    createdAt: soldAt,
  };

  return { sale, movements: newMovements, lotStockChanges };
}

export function buildSaleCancellation(params: {
  sale: Sale;
  saleId: string;
  cancelledAt: string;
  user: string;
  document: string;
}): { sale: Sale; movements: Movement[] } {
  const { sale, saleId, cancelledAt, user, document } = params;
  if (sale.status === 'Anulada') throw new Error('La venta ya está anulada');
  const movements: Movement[] = sale.lines.map((line, index) => ({
    id: `${saleId}_rev_${index + 1}`,
    date: cancelledAt,
    skuId: line.skuId,
    type: 'Anulación de venta',
    quantity: line.quantity,
    unitCostCents: line.unitCostCents,
    reason: 'Anulación',
    document,
    user,
    note: `Reversa de ${sale.number}`,
  }));
  return {
    sale: { ...sale, status: 'Anulada' },
    movements,
  };
}

export function buildMermaMovement(params: {
  skuId: string;
  quantity: number;
  unitCostCents: Cents;
  reason: 'Rotura' | 'Vencimiento' | 'Faltante' | 'Defecto' | 'Degustación';
  note: string;
  document: string;
  date: string;
  user: string;
  id: string;
}): Movement {
  if (!params.note.trim()) throw new Error('La merma requiere una nota');
  if (params.quantity <= 0) throw new Error('La cantidad debe ser mayor a cero');
  return {
    id: params.id,
    date: params.date,
    skuId: params.skuId,
    type: 'Merma',
    quantity: params.quantity,
    unitCostCents: params.unitCostCents,
    reason: params.reason,
    document: params.document,
    user: params.user,
    note: params.note.trim(),
  };
}

export function isAdditionMovement(movement: Movement): boolean {
  return isStockIn(movement.type);
}
