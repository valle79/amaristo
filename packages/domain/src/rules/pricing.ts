import type { Cents } from '../value-objects/money';
import { roundHalfUp } from '../value-objects/money';
import {
  IGV_RATE,
  LINE_MARGIN_MIN,
  MANUAL_DISCOUNT_MAX_SELLER,
  VOLUME_DISCOUNT_TIERS,
  type VolumeTier,
} from './constants';

export function volumeDiscountRate(quantity: number, tiers: readonly VolumeTier[] = VOLUME_DISCOUNT_TIERS): number {
  const sorted = [...tiers].sort((a, b) => b.minUnits - a.minUnits);
  return sorted.find((t) => quantity >= t.minUnits)?.rate ?? 0;
}

export interface QuoteLineCalculationInput {
  unitListPriceCents: Cents;
  quantity: number;
  unitCostWithoutIgvCents: Cents;
  loyaltyRate: number;
  manualRate: number;
  maxManualRate?: number;
  igvRate?: number;
  tiers?: readonly VolumeTier[];
}

export interface QuoteLineCalculation {
  volumeRate: number;
  loyaltyRate: number;
  manualRate: number;
  grossCents: Cents;
  lineTotalCents: Cents;
  lineBaseCents: Cents;
  lineIgvCents: Cents;
  lineCostCents: Cents;
  marginRate: number;
  belowMinimumMargin: boolean;
}

export function calculateQuoteLine(input: QuoteLineCalculationInput): QuoteLineCalculation {
  if (input.quantity <= 0) throw new Error('La cantidad debe ser mayor a cero');
  if (input.unitListPriceCents <= 0) throw new Error('El precio de lista debe ser mayor a cero');
  if (input.unitCostWithoutIgvCents < 0) throw new Error('El costo no puede ser negativo');
  const maxManualRate = input.maxManualRate ?? MANUAL_DISCOUNT_MAX_SELLER;
  if (input.manualRate < 0 || input.manualRate > maxManualRate) {
    throw new Error(`El descuento manual no puede superar ${(maxManualRate * 100).toFixed(0)} %`);
  }
  if (input.manualRate > 1) {
    throw new Error('El descuento manual no puede superar 100 %');
  }

  const igvRate = input.igvRate ?? IGV_RATE;
  const volumeRate = volumeDiscountRate(input.quantity, input.tiers);
  const grossCents = Math.round(input.unitListPriceCents * input.quantity);
  const discounted = grossCents * (1 - volumeRate) * (1 - input.loyaltyRate) * (1 - input.manualRate);
  const lineTotalCents = roundHalfUp(discounted);
  const lineBaseCents = roundHalfUp(lineTotalCents / (1 + igvRate));
  const lineIgvCents = lineTotalCents - lineBaseCents;
  const lineCostCents = Math.round(input.unitCostWithoutIgvCents * input.quantity);
  const marginRate = lineBaseCents === 0 ? 0 : (lineBaseCents - lineCostCents) / lineBaseCents;

  return {
    volumeRate,
    loyaltyRate: input.loyaltyRate,
    manualRate: input.manualRate,
    grossCents,
    lineTotalCents,
    lineBaseCents,
    lineIgvCents,
    lineCostCents,
    marginRate,
    belowMinimumMargin: marginRate < LINE_MARGIN_MIN,
  };
}

export interface QuoteTotalsInput {
  grossCents: Cents;
  lineTotalCents: Cents;
  lineBaseCents: Cents;
  lineIgvCents: Cents;
  lineCostCents: Cents;
}

export function sumQuoteTotals(lines: QuoteTotalsInput[]) {
  const totalCents = lines.reduce((acc, l) => acc + l.lineTotalCents, 0);
  const baseCents = lines.reduce((acc, l) => acc + l.lineBaseCents, 0);
  const igvCents = lines.reduce((acc, l) => acc + l.lineIgvCents, 0);
  const grossCents = lines.reduce((acc, l) => acc + l.grossCents, 0);
  const costCents = lines.reduce((acc, l) => acc + l.lineCostCents, 0);
  return {
    subtotalCents: grossCents,
    discountCents: grossCents - totalCents,
    totalCents,
    baseCents,
    igvCents,
    costCents,
    marginRate: baseCents === 0 ? 0 : (baseCents - costCents) / baseCents,
  };
}

export function calculateMarginRate(baseCents: Cents, costCents: Cents): number {
  return baseCents === 0 ? 0 : (baseCents - costCents) / baseCents;
}

export function nextVolumeTier(quantity: number, tiers: readonly VolumeTier[] = VOLUME_DISCOUNT_TIERS): { extraUnits: number; rate: number } | null {
  const higher = tiers
    .filter((t) => t.minUnits > quantity)
    .sort((a, b) => a.minUnits - b.minUnits)[0];
  if (!higher) return null;
  return { extraUnits: higher.minUnits - quantity, rate: higher.rate };
}
