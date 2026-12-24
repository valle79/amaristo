import { describe, expect, it } from 'vitest';
import { calculateQuoteLine, nextVolumeTier, sumQuoteTotals, volumeDiscountRate } from '../src/rules/pricing';
import { solesToCents } from '../src/value-objects/money';

describe('caso de prueba obligatorio de cotización', () => {
  it('precio 89.90, 24 unidades, volumen 3%, Corona Oro 4%, costo 58.00', () => {
    const line = calculateQuoteLine({
      unitListPriceCents: solesToCents(89.9),
      quantity: 24,
      unitCostWithoutIgvCents: solesToCents(58),
      loyaltyRate: 0.04,
      manualRate: 0,
    });

    expect(line.volumeRate).toBe(0.03);
    expect(line.lineTotalCents).toBe(solesToCents(2009.16));
    expect(line.lineBaseCents).toBe(solesToCents(1702.68));
    expect(line.lineIgvCents).toBe(solesToCents(306.48));
    expect(line.marginRate).toBeCloseTo(0.1825, 4);
  });

  it('suma totales de líneas', () => {
    const line = calculateQuoteLine({
      unitListPriceCents: solesToCents(89.9),
      quantity: 24,
      unitCostWithoutIgvCents: solesToCents(58),
      loyaltyRate: 0.04,
      manualRate: 0,
    });
    const totals = sumQuoteTotals([line]);
    expect(totals.totalCents).toBe(200916);
    expect(totals.baseCents).toBe(170268);
    expect(totals.igvCents).toBe(30648);
  });
});

describe('tramos de descuento por volumen', () => {
  it('aplica 0%, 3% y 5% según unidades', () => {
    expect(volumeDiscountRate(11)).toBe(0);
    expect(volumeDiscountRate(12)).toBe(0.03);
    expect(volumeDiscountRate(35)).toBe(0.03);
    expect(volumeDiscountRate(36)).toBe(0.05);
  });

  it('sugiere el siguiente tramo', () => {
    expect(nextVolumeTier(20)).toEqual({ extraUnits: 16, rate: 0.05 });
    expect(nextVolumeTier(40)).toBeNull();
  });
});

describe('validaciones de cotización', () => {
  it('rechaza descuento manual superior al límite del vendedor', () => {
    expect(() =>
      calculateQuoteLine({
        unitListPriceCents: 10000,
        quantity: 1,
        unitCostWithoutIgvCents: 5000,
        loyaltyRate: 0,
        manualRate: 0.04,
      }),
    ).toThrow();
  });

  it('permite descuento manual amplio cuando se configura el límite de administrador', () => {
    const line = calculateQuoteLine({
      unitListPriceCents: 10000,
      quantity: 1,
      unitCostWithoutIgvCents: 5000,
      loyaltyRate: 0,
      manualRate: 0.33,
      maxManualRate: 1,
    });
    expect(line.manualRate).toBe(0.33);
    expect(line.lineTotalCents).toBe(6700);
    expect(() =>
      calculateQuoteLine({
        unitListPriceCents: 10000,
        quantity: 1,
        unitCostWithoutIgvCents: 5000,
        loyaltyRate: 0,
        manualRate: 1.01,
        maxManualRate: 1,
      }),
    ).toThrow();
  });

  it('marca línea bajo margen mínimo', () => {
    const line = calculateQuoteLine({
      unitListPriceCents: solesToCents(10),
      quantity: 1,
      unitCostWithoutIgvCents: solesToCents(8),
      loyaltyRate: 0,
      manualRate: 0,
    });
    expect(line.belowMinimumMargin).toBe(true);
  });
});
