import { describe, expect, it } from 'vitest';
import { evaluateClientStage, averageDaysBetweenPurchases, suggestedActionForStage } from '../src/rules/client-stage';
import { resolveLoyaltyLevel, nextLoyaltyLevel } from '../src/rules/loyalty';
import { solesToCents } from '../src/value-objects/money';

const ref = '2026-12-22T12:00:00Z';

describe('etapas de cliente', () => {
  it('Prospecto sin compras ni cotizaciones', () => {
    expect(evaluateClientStage({ purchaseDates: [], quoteCount: 0, referenceDate: ref })).toBe('Prospecto');
    expect(suggestedActionForStage('Prospecto')).toBe('Primer contacto');
  });

  it('Cotizado con cotización y sin compras', () => {
    expect(evaluateClientStage({ purchaseDates: [], quoteCount: 1, referenceDate: ref })).toBe('Cotizado');
  });

  it('Nuevo con una compra reciente', () => {
    expect(evaluateClientStage({ purchaseDates: ['2026-12-01T12:00:00Z'], quoteCount: 0, referenceDate: ref })).toBe('Nuevo');
  });

  it('Recurrente con dos compras recientes', () => {
    expect(
      evaluateClientStage({
        purchaseDates: ['2026-11-01T12:00:00Z', '2026-12-10T12:00:00Z'],
        quoteCount: 0,
        referenceDate: ref,
      }),
    ).toBe('Recurrente');
  });

  it('En riesgo según F y D', () => {
    expect(
      evaluateClientStage({
        purchaseDates: ['2026-07-01T12:00:00Z', '2026-09-01T12:00:00Z'],
        quoteCount: 0,
        referenceDate: ref,
      }),
    ).toBe('En riesgo');
  });

  it('Inactivo cuando D supera máximo(90, 3F)', () => {
    expect(
      evaluateClientStage({
        purchaseDates: ['2026-01-01T12:00:00Z', '2026-02-01T12:00:00Z'],
        quoteCount: 0,
        referenceDate: ref,
      }),
    ).toBe('Inactivo');
  });

  it('F = 30 con una sola compra', () => {
    expect(averageDaysBetweenPurchases(['2026-01-01T12:00:00Z'])).toBe(30);
  });
});

describe('niveles de fidelización', () => {
  it('resuelve nivel según compras netas sin IGV', () => {
    expect(resolveLoyaltyLevel(solesToCents(0)).name).toBe('Corona Bronce');
    expect(resolveLoyaltyLevel(solesToCents(5000)).name).toBe('Corona Plata');
    expect(resolveLoyaltyLevel(solesToCents(20000)).name).toBe('Corona Oro');
    expect(resolveLoyaltyLevel(solesToCents(50000)).name).toBe('Corona Real');
    expect(resolveLoyaltyLevel(solesToCents(20000)).discountRate).toBe(0.04);
  });

  it('indica cuánto falta para el siguiente nivel', () => {
    expect(nextLoyaltyLevel(solesToCents(20000))?.level.name).toBe('Corona Real');
    expect(nextLoyaltyLevel(solesToCents(20000))?.missingCents).toBe(solesToCents(30000));
    expect(nextLoyaltyLevel(solesToCents(60000))).toBeNull();
  });
});
