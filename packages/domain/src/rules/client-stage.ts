import type { ClientStage } from '../entities/client';
import {
  STAGE_AT_RISK_DAYS_BASE,
  STAGE_AT_RISK_FACTOR,
  STAGE_INACTIVE_DAYS_BASE,
  STAGE_INACTIVE_FACTOR,
  STAGE_SINGLE_PURCHASE_F_DAYS,
} from './constants';

export interface StageEvaluationInput {
  purchaseDates: string[];
  quoteCount: number;
  referenceDate: string;
}

function daysBetween(from: string, to: string): number {
  const start = new Date(from).getTime();
  const end = new Date(to).getTime();
  return Math.max(0, Math.floor((end - start) / (1000 * 60 * 60 * 24)));
}

export function averageDaysBetweenPurchases(purchaseDates: string[]): number {
  if (purchaseDates.length <= 1) return STAGE_SINGLE_PURCHASE_F_DAYS;
  const sorted = [...purchaseDates].map((d) => new Date(d).getTime()).sort((a, b) => a - b);
  const total = sorted[sorted.length - 1] - sorted[0];
  return Math.max(1, Math.round(total / (sorted.length - 1) / (1000 * 60 * 60 * 24)));
}

export function evaluateClientStage(input: StageEvaluationInput): ClientStage {
  const { purchaseDates, quoteCount, referenceDate } = input;
  if (purchaseDates.length === 0 && quoteCount === 0) return 'Prospecto';
  if (purchaseDates.length === 0 && quoteCount > 0) return 'Cotizado';

  const sorted = [...purchaseDates].sort((a, b) => a.localeCompare(b));
  const lastPurchase = sorted[sorted.length - 1];
  const daysSinceLast = daysBetween(lastPurchase, referenceDate);
  const frequency = averageDaysBetweenPurchases(purchaseDates);

  if (daysSinceLast > Math.max(STAGE_INACTIVE_DAYS_BASE, STAGE_INACTIVE_FACTOR * frequency)) {
    return 'Inactivo';
  }
  if (daysSinceLast > Math.max(STAGE_AT_RISK_DAYS_BASE, STAGE_AT_RISK_FACTOR * frequency)) {
    return 'En riesgo';
  }
  if (purchaseDates.length >= 2) return 'Recurrente';
  return 'Nuevo';
}

export function suggestedActionForStage(stage: ClientStage): string {
  const actions: Record<ClientStage, string> = {
    Prospecto: 'Primer contacto',
    Cotizado: 'Dar seguimiento',
    Inactivo: 'Campaña de recuperación',
    'En riesgo': 'Llamar con su pedido habitual',
    Recurrente: 'Ofrecer complementos',
    Nuevo: 'Incentivar la segunda compra',
  };
  return actions[stage];
}
