import { describe, expect, it } from 'vitest';
import {
  calculateAverageCost,
  evaluateStockAlerts,
  selectLotsFefo,
  stockFromMovements,
} from '../src/rules/inventory';
import { solesToCents } from '../src/value-objects/money';
import type { Lot, Movement } from '../src/entities/inventory';

describe('costo promedio', () => {
  it('recalcula en cada entrada', () => {
    expect(calculateAverageCost(10, solesToCents(20), 10, solesToCents(30))).toBe(solesToCents(25));
  });
});

describe('FEFO', () => {
  const lots: Lot[] = [
    { id: 'l1', skuId: 's1', code: 'A', expiresAt: '2027-03-01', quantity: 5, createdAt: '2026-01-01T00:00:00Z' },
    { id: 'l2', skuId: 's1', code: 'B', expiresAt: '2026-12-30', quantity: 4, createdAt: '2026-02-01T00:00:00Z' },
    { id: 'l3', skuId: 's1', code: 'C', quantity: 10, createdAt: '2026-01-01T00:00:00Z' },
  ];

  it('sale primero el lote que vence antes', () => {
    const selected = selectLotsFefo(lots, 6);
    expect(selected.map((l) => l.code)).toEqual(['B', 'A']);
    expect(selected.map((l) => l.quantity)).toEqual([4, 2]);
  });

  it('sin vencimiento usa el más antiguo', () => {
    const noExpiry: Lot[] = [
      { id: 'n1', skuId: 's1', code: 'Viejo', quantity: 3, createdAt: '2026-01-01T00:00:00Z' },
      { id: 'n2', skuId: 's1', code: 'Nuevo', quantity: 3, createdAt: '2026-06-01T00:00:00Z' },
    ];
    expect(selectLotsFefo(noExpiry, 4).map((l) => l.code)).toEqual(['Viejo', 'Nuevo']);
  });

  it('lanza error si no hay stock suficiente', () => {
    expect(() => selectLotsFefo(lots, 100)).toThrow('Stock insuficiente');
  });
});

describe('stock desde movimientos', () => {
  it('suma entradas y resta salidas', () => {
    const movements: Movement[] = [
      { id: 'm1', date: '2026-01-01', skuId: 's1', type: 'Entrada por compra', quantity: 20, unitCostCents: 1000, reason: 'Compra', document: 'E1', user: 'Almacén' },
      { id: 'm2', date: '2026-01-02', skuId: 's1', type: 'Venta', quantity: 5, unitCostCents: 1000, reason: 'Venta', document: 'V1', user: 'Vendedor' },
      { id: 'm3', date: '2026-01-03', skuId: 's1', type: 'Merma', quantity: 2, unitCostCents: 1000, reason: 'Rotura', document: 'M1', user: 'Almacén' },
      { id: 'm4', date: '2026-01-04', skuId: 's1', type: 'Anulación de venta', quantity: 5, unitCostCents: 1000, reason: 'Anulación', document: 'A1', user: 'Administrador' },
    ];
    expect(stockFromMovements(movements, 's1')).toBe(18);
  });
});

describe('alertas de stock', () => {
  it('agotado y bajo mínimo', () => {
    const base = {
      skuId: 's1',
      code: 'AM-01',
      minStock: 5,
      dailyAverageSales: 2,
      replenishmentDays: 7,
      safetyStockDays: 3,
      daysWithoutSales: 0,
      expiringLotsCount: 0,
    };
    expect(evaluateStockAlerts({ ...base, stock: 0 }).map((a) => a.type)).toEqual(['Agotado']);
    expect(evaluateStockAlerts({ ...base, stock: 3 }).map((a) => a.type)).toContain('Bajo mínimo');
    expect(evaluateStockAlerts({ ...base, stock: 3 }).map((a) => a.type)).toContain('Reponer pronto');
    expect(evaluateStockAlerts({ ...base, stock: 50, daysWithoutSales: 65, expiringLotsCount: 1 }).map((a) => a.type)).toEqual(['Por vencer', 'Sin rotación']);
  });
});
