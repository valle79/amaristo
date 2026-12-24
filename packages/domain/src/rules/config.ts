import type { LoyaltyLevelConfig, VolumeTier } from './constants';
import { DEFAULT_CONFIG } from './constants';

export interface Config {
  igvRate: number;
  volumeDiscountTiers: VolumeTier[];
  loyaltyLevels: LoyaltyLevelConfig[];
  manualDiscountMaxSeller: number;
  lineMarginMin: number;
  quoteValidityDays: number;
  expirySoonDays: number;
  noRotationDays: number;
  replenishmentDays: number;
  safetyStockDays: number;
}

export function defaultConfig(): Config {
  return JSON.parse(JSON.stringify(DEFAULT_CONFIG)) as Config;
}
