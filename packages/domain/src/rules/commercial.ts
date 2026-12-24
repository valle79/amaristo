import type { Lot, Movement } from '../entities/inventory';
import type { Quote } from '../entities/quote';
import type { Role } from '../entities/client';
import { ROLE_PERMISSIONS } from './constants';
import type { Config } from './config';
import { selectLotsFefo, stockFromMovements } from './inventory';

export { unitsFromPacks, packsFromUnits, calculateReorderPoint, suggestPurchasePacks } from './inventory';

export function isLotExpired(lot: Lot, referenceDate: string): boolean {
  if (!lot.expiresAt) return false;
  return new Date(lot.expiresAt).getTime() < new Date(referenceDate).getTime();
}

export interface StockAvailability {
  requested: number;
  totalStock: number;
  expiredStock: number;
  sellableStock: number;
  shortage: number;
  ok: boolean;
}

export function validateStockAvailability(params: {
  skuId: string;
  requested: number;
  movements: Movement[];
  lots: Lot[];
  referenceDate: string;
}): StockAvailability {
  const { skuId, requested, movements, lots, referenceDate } = params;
  if (!Number.isInteger(requested) || requested <= 0) throw new Error('La cantidad solicitada debe ser un entero mayor a cero');
  const totalStock = stockFromMovements(movements, skuId);
  const skuLots = lots.filter((l) => l.skuId === skuId && l.quantity > 0);
  const expiredStock = skuLots
    .filter((l) => isLotExpired(l, referenceDate))
    .reduce((acc, l) => acc + l.quantity, 0);
  const sellableStock = Math.max(0, Math.min(totalStock, totalStock - expiredStock));
  const shortage = Math.max(0, requested - sellableStock);
  try {
    selectLotsFefo(skuLots, requested, referenceDate);
  } catch {
    return { requested, totalStock, expiredStock, sellableStock, shortage: Math.max(shortage, 1), ok: false };
  }
  return { requested, totalStock, expiredStock, sellableStock, shortage, ok: shortage === 0 };
}

export function isQuoteExpired(quote: Quote, referenceDate: string): boolean {
  return (quote.status === 'Borrador' || quote.status === 'Enviada' || quote.status === 'Aprobada') &&
    quote.validUntil < referenceDate;
}

export function validateManualDiscountForRole(role: Role, rate: number, config: Config): void {
  if (rate < 0) throw new Error('El descuento manual no puede ser negativo');
  if (role === 'Administrador') {
    if (rate > 1) throw new Error('El descuento manual no puede superar 100 %');
    return;
  }
  if (rate > config.manualDiscountMaxSeller) {
    throw new Error(`El descuento manual del vendedor no puede superar ${(config.manualDiscountMaxSeller * 100).toFixed(0)} %`);
  }
}

export function canApproveQuote(role: Role, quote: Quote, config: Config): boolean {
  if (role === 'Administrador') return true;
  if (quote.requiresAdminApproval) return false;
  return quote.lines.every((line) => line.marginRate >= config.lineMarginMin);
}

export type ModuleKey = 'dashboard' | 'clients' | 'inventory' | 'quote' | 'sales' | 'config' | 'communications';

export function canAccessModule(role: Role, module: ModuleKey): boolean {
  const p = ROLE_PERMISSIONS[role];
  switch (module) {
    case 'dashboard': return true;
    case 'clients': case 'quote': case 'sales': case 'communications': return p.manageClientsAndQuote;
    case 'inventory': return p.registerEntriesAndMermas || p.viewCosts !== 'none';
    case 'config': return p.changeSettings;
  }
}
