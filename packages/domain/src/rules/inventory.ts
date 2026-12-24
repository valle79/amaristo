import type { Lot, Movement, MovementType } from '../entities/inventory';
import { OUT_MOVEMENT_TYPES, STOP_MOVEMENT_TYPES } from './constants';
import type { Cents } from '../value-objects/money';

export function isStockIn(type: MovementType): boolean {
  return (STOP_MOVEMENT_TYPES as readonly string[]).includes(type);
}

export function isStockOut(type: MovementType): boolean {
  return (OUT_MOVEMENT_TYPES as readonly string[]).includes(type);
}

export function signedQuantity(movement: Movement): number {
  if (isStockIn(movement.type)) return movement.quantity;
  if (isStockOut(movement.type)) return -movement.quantity;
  return 0;
}

export function stockFromMovements(movements: Movement[], skuId: string): number {
  return movements
    .filter((m) => m.skuId === skuId)
    .reduce((total, m) => total + signedQuantity(m), 0);
}

export function calculateAverageCost(
  currentStock: number,
  currentAverageCostCents: Cents,
  incomingQuantity: number,
  incomingUnitCostCents: Cents,
): Cents {
  if (incomingQuantity <= 0) throw new Error('La cantidad entrante debe ser mayor a cero');
  const totalUnits = currentStock + incomingQuantity;
  if (totalUnits <= 0) throw new Error('El stock resultante debe ser mayor a cero');
  return Math.round(
    (currentStock * currentAverageCostCents + incomingQuantity * incomingUnitCostCents) / totalUnits,
  );
}

export function selectLotsFefo(lots: Lot[], quantity: number, referenceDate?: string): Lot[] {
  if (quantity <= 0) return [];
  const sorted = [...lots]
    .filter((l) => l.quantity > 0)
    .sort((a, b) => {
      if (a.expiresAt && b.expiresAt) return a.expiresAt.localeCompare(b.expiresAt);
      if (a.expiresAt) return -1;
      if (b.expiresAt) return 1;
      return a.createdAt.localeCompare(b.createdAt);
    });

  const selected: Lot[] = [];
  let remaining = quantity;
  for (const lot of sorted) {
    if (
      referenceDate &&
      lot.expiresAt &&
      new Date(lot.expiresAt).getTime() < new Date(referenceDate).getTime()
    ) {
      continue;
    }
    const take = Math.min(remaining, lot.quantity);
    selected.push({ ...lot, quantity: take });
    remaining -= take;
    if (remaining <= 0) break;
  }
  if (remaining > 0) {
    throw new Error(`Stock insuficiente en lotes: faltan ${remaining} unidades`);
  }
  return selected;
}

export function unitsFromPacks(packs: number, unitsPerPack: number): number {
  if (!Number.isInteger(packs) || packs < 0) throw new Error('El número de cajas/packs debe ser un entero no negativo');
  if (!Number.isInteger(unitsPerPack) || unitsPerPack <= 0) throw new Error('Las unidades por empaque deben ser mayores a cero');
  return packs * unitsPerPack;
}

export function packsFromUnits(units: number, unitsPerPack: number): number {
  if (!Number.isInteger(units) || units < 0) throw new Error('Las unidades deben ser un entero no negativo');
  if (!Number.isInteger(unitsPerPack) || unitsPerPack <= 0) throw new Error('Las unidades por empaque deben ser mayores a cero');
  return Math.ceil(units / unitsPerPack);
}

export function calculateReorderPoint(
  dailyAverageUnits: number,
  replenishmentDays: number,
  safetyStockDays: number,
): number {
  if (dailyAverageUnits < 0 || replenishmentDays < 0 || safetyStockDays < 0) {
    throw new Error('Los parámetros de reposición no pueden ser negativos');
  }
  return Math.ceil(dailyAverageUnits * (replenishmentDays + safetyStockDays));
}

export function suggestPurchasePacks(params: {
  currentStock: number;
  optimalStock: number;
  unitsPerPack: number;
  dailyAverageUnits: number;
  replenishmentDays: number;
  safetyStockDays: number;
}): number {
  const reorderPoint = calculateReorderPoint(
    params.dailyAverageUnits,
    params.replenishmentDays,
    params.safetyStockDays,
  );
  if (params.currentStock > reorderPoint) return 0;
  const target = Math.max(params.optimalStock, reorderPoint);
  return packsFromUnits(Math.max(0, target - params.currentStock), params.unitsPerPack);
}

export interface StockAlert {
  skuId: string;
  code: string;
  type: 'Agotado' | 'Bajo mínimo' | 'Reponer pronto' | 'Por vencer' | 'Sin rotación';
  detail: string;
  suggestedPacks?: number;
}

export interface SkuAlertInput {
  skuId: string;
  code: string;
  stock: number;
  minStock: number;
  dailyAverageSales: number;
  replenishmentDays: number;
  safetyStockDays: number;
  daysWithoutSales: number;
  expiringLotsCount: number;
  unitsPerPack?: number;
}

export function evaluateStockAlerts(input: SkuAlertInput): StockAlert[] {
  const alerts: StockAlert[] = [];
  const suggestedPacks = input.unitsPerPack
    ? (() => {
        const reorderPoint = calculateReorderPoint(input.dailyAverageSales, input.replenishmentDays, input.safetyStockDays);
        return suggestPurchasePacks({
          currentStock: input.stock,
          optimalStock: Math.max(input.minStock, reorderPoint, Math.ceil(input.dailyAverageSales * input.replenishmentDays * 2)),
          unitsPerPack: input.unitsPerPack!,
          dailyAverageUnits: input.dailyAverageSales,
          replenishmentDays: input.replenishmentDays,
          safetyStockDays: input.safetyStockDays,
        });
      })()
    : undefined;

  if (input.stock === 0) {
    alerts.push({
      skuId: input.skuId,
      code: input.code,
      type: 'Agotado',
      detail: 'Sin stock disponible',
      suggestedPacks,
    });
    return alerts;
  }
  if (input.stock <= input.minStock) {
    alerts.push({
      skuId: input.skuId,
      code: input.code,
      type: 'Bajo mínimo',
      detail: `Stock ${input.stock} ≤ mínimo ${input.minStock}${suggestedPacks ? ` · pedir ${suggestedPacks} caja(s)` : ''}`,
      suggestedPacks,
    });
  }
  const reorderPoint = calculateReorderPoint(
    input.dailyAverageSales,
    input.replenishmentDays,
    input.safetyStockDays,
  );
  if (reorderPoint > 0 && input.stock <= reorderPoint) {
    alerts.push({
      skuId: input.skuId,
      code: input.code,
      type: 'Reponer pronto',
      detail: `Punto de reposición ${reorderPoint}${suggestedPacks ? ` · pedir ${suggestedPacks} caja(s)` : ''}`,
      suggestedPacks,
    });
  }
  if (input.expiringLotsCount > 0) {
    alerts.push({
      skuId: input.skuId,
      code: input.code,
      type: 'Por vencer',
      detail: `${input.expiringLotsCount} lote(s) por vencer en 30 días`,
    });
  }
  if (input.daysWithoutSales >= 60) {
    alerts.push({
      skuId: input.skuId,
      code: input.code,
      type: 'Sin rotación',
      detail: `Sin ventas en ${input.daysWithoutSales} días`,
    });
  }
  return alerts;
}
