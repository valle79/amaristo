import type { LoyaltyLevelConfig, VolumeTier } from './constants';
import { DEFAULT_CONFIG } from './constants';
import type { NotificationPreferences } from './tasks';

const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  showOnLogin: true,
  reminderHours: 24,
  maxTasks: 60,
  quoteFollowUpDays: 3,
  clientFollowUpDays: 15,
  modules: {
    inventario: true,
    clientes: true,
    cotizaciones: true,
    ventas: true,
    compras: true,
  },
};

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
  notificationPreferences?: NotificationPreferences;
}

export function defaultConfig(): Config {
  return {
    ...(JSON.parse(JSON.stringify(DEFAULT_CONFIG)) as Config),
    notificationPreferences: { ...DEFAULT_NOTIFICATION_PREFERENCES, modules: { ...DEFAULT_NOTIFICATION_PREFERENCES.modules } },
  };
}

export function mergeConfig(config?: Partial<Config> | null): Config {
  const base = defaultConfig();
  if (!config) return base;
  return {
    ...base,
    ...config,
    volumeDiscountTiers: config.volumeDiscountTiers ?? base.volumeDiscountTiers,
    loyaltyLevels: config.loyaltyLevels ?? base.loyaltyLevels,
    notificationPreferences: {
      ...DEFAULT_NOTIFICATION_PREFERENCES,
      ...(base.notificationPreferences ?? {}),
      ...(config.notificationPreferences ?? {}),
      modules: {
        ...DEFAULT_NOTIFICATION_PREFERENCES.modules,
        ...(base.notificationPreferences?.modules ?? {}),
        ...(config.notificationPreferences?.modules ?? {}),
      },
    },
  };
}

