import type { LoyaltyLevelName } from '../entities/client';
import type { LoyaltyLevelConfig } from './constants';
import { LOYALTY_LEVELS } from './constants';
import { centsToSoles } from '../value-objects/money';

export function resolveLoyaltyLevel(
  netPurchaseCents: number,
  levels: readonly LoyaltyLevelConfig[] = LOYALTY_LEVELS,
): LoyaltyLevelConfig {
  const sorted = [...levels].sort((a, b) => b.minNetSoles - a.minNetSoles);
  return sorted.find((level) => netPurchaseCents >= Math.round(level.minNetSoles * 100)) ?? sorted[sorted.length - 1];
}

export function loyaltyDiscountRate(
  level: LoyaltyLevelName,
  levels: readonly LoyaltyLevelConfig[] = LOYALTY_LEVELS,
): number {
  return levels.find((l) => l.name === level)?.discountRate ?? 0;
}

export interface NextLevelInfo {
  level: LoyaltyLevelConfig;
  missingCents: number;
}

export function nextLoyaltyLevel(
  netPurchaseCents: number,
  levels: readonly LoyaltyLevelConfig[] = LOYALTY_LEVELS,
): NextLevelInfo | null {
  const sorted = [...levels].sort((a, b) => a.minNetSoles - b.minNetSoles);
  const current = resolveLoyaltyLevel(netPurchaseCents, sorted);
  const next = sorted.find((l) => l.minNetSoles > current.minNetSoles);
  if (!next) return null;
  return {
    level: next,
    missingCents: Math.max(0, Math.round(next.minNetSoles * 100) - netPurchaseCents),
  };
}

export function formatMissingForNextLevel(info: NextLevelInfo): string {
  return `Faltan S/ ${centsToSoles(info.missingCents).toFixed(2)} para ${info.level.name}`;
}
