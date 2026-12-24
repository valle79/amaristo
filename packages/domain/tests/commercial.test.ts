import { describe, expect, it } from 'vitest';
import {
  calculateReorderPoint,
  canAccessModule,
  canApproveQuote,
  isLotExpired,
  isQuoteExpired,
  packsFromUnits,
  suggestPurchasePacks,
  unitsFromPacks,
  validateManualDiscountForRole,
  validateStockAvailability,
} from '../src/rules/commercial';
import { defaultConfig } from '../src/rules/config';
import type { Lot, Movement, Quote } from '../src/index';

describe('empaques de bebidas', () => {
  it('convierte cajas a unidades y unidades a cajas redondeando hacia arriba', () => {
    expect(unitsFromPacks(4, 12)).toBe(48);
    expect(packsFromUnits(50, 12)).toBe(5);
    expect(() => unitsFromPacks(1, 0)).toThrow();
  });
});

describe('disponibilidad FEFO con bloqueo de vencidos', () => {
  const movements: Movement[] = [
    { id: 'm1', date: '2026-01-01', skuId: 'sku1', type: 'Entrada por compra', quantity: 20, unitCostCents: 1000, reason: 'Compra', document: 'C1', user: 'Almacén' },
  ];
  const lots: Lot[] = [
    { id: 'l1', skuId: 'sku1', code: 'L1', expiresAt: '2025-12-01', quantity: 8, createdAt: '2025-01-01' },
    { id: 'l2', skuId: 'sku1', code: 'L2', expiresAt: '2027-06-01', quantity: 12, createdAt: '2025-01-01' },
  ];

  it('bloquea lotes vencidos para la venta', () => {
    const result = validateStockAvailability({
      skuId: 'sku1',
      requested: 15,
      movements,
      lots,
      referenceDate: '2026-05-01',
    });
    expect(result.totalStock).toBe(20);
    expect(result.expiredStock).toBe(8);
    expect(result.sellableStock).toBe(12);
    expect(result.ok).toBe(false);
    expect(result.shortage).toBe(3);
  });

  it('permite vender dentro del stock vigente', () => {
    const result = validateStockAvailability({
      skuId: 'sku1',
      requested: 12,
      movements,
      lots,
      referenceDate: '2026-05-01',
    });
    expect(result.ok).toBe(true);
    expect(result.shortage).toBe(0);
  });

  it('identifica lotes vencidos', () => {
    expect(isLotExpired(lots[0], '2026-05-01')).toBe(true);
    expect(isLotExpired(lots[1], '2026-05-01')).toBe(false);
  });
});

describe('reposición sugerida', () => {
  it('calcula punto de reposición y cajas a pedir', () => {
    expect(calculateReorderPoint(4, 7, 3)).toBe(40);
    expect(suggestPurchasePacks({
      currentStock: 20,
      optimalStock: 120,
      unitsPerPack: 12,
      dailyAverageUnits: 4,
      replenishmentDays: 7,
      safetyStockDays: 3,
    })).toBe(9);
    expect(suggestPurchasePacks({
      currentStock: 100,
      optimalStock: 120,
      unitsPerPack: 12,
      dailyAverageUnits: 4,
      replenishmentDays: 7,
      safetyStockDays: 3,
    })).toBe(0);
  });
});

describe('autorización y vigencia', () => {
  const config = defaultConfig();
  const quote: Quote = {
    id: 'q1', number: 'C-00001', clientId: 'c1', clientName: 'Cliente',
    clientLoyaltyLevel: 'Corona Bronce', status: 'Enviada',
    issuedAt: '2026-01-01', validUntil: '2026-01-08', seller: 'Williams', sellerRole: 'Vendedor',
    lines: [], appliedRules: { volumeRate: 0, loyaltyRate: 0, manualRate: 0 },
    totals: { subtotalCents: 0, discountCents: 0, totalCents: 0, baseCents: 0, igvCents: 0, costCents: 0, marginRate: 0 },
    requiresAdminApproval: false, createdAt: '2026-01-01', updatedAt: '2026-01-01',
  };

  it('limita descuento manual del vendedor y permite al administrador', () => {
    expect(() => validateManualDiscountForRole('Vendedor', 0.04, config)).toThrow();
    expect(() => validateManualDiscountForRole('Administrador', 0.15, config)).not.toThrow();
  });

  it('aprueba solo Administrador cuando hay bajo margen', () => {
    expect(canApproveQuote('Administrador', { ...quote, requiresAdminApproval: true }, config)).toBe(true);
    expect(canApproveQuote('Vendedor', { ...quote, requiresAdminApproval: true }, config)).toBe(false);
  });

  it('detecta cotización vencida', () => {
    expect(isQuoteExpired(quote, '2026-01-10')).toBe(true);
    expect(isQuoteExpired(quote, '2026-01-05')).toBe(false);
  });

  it('filtra módulos por matriz de roles', () => {
    expect(canAccessModule('Vendedor', 'communications')).toBe(true);
    expect(canAccessModule('Vendedor', 'inventory')).toBe(false);
    expect(canAccessModule('Almacén', 'inventory')).toBe(true);
    expect(canAccessModule('Almacén', 'quote')).toBe(false);
    expect(canAccessModule('Administrador', 'config')).toBe(true);
  });
});
