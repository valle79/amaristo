import type { LoyaltyLevelName } from '../entities/client';
import { solesToCents } from '../value-objects/money';

export interface LoyaltyLevelConfig {
  name: LoyaltyLevelName;
  minNetSoles: number;
  discountRate: number;
}

export const IGV_RATE = 0.18;

export const LOYALTY_LEVELS: readonly LoyaltyLevelConfig[] = [
  { name: 'Corona Bronce', minNetSoles: 0, discountRate: 0 },
  { name: 'Corona Plata', minNetSoles: 5000, discountRate: 0.02 },
  { name: 'Corona Oro', minNetSoles: 20000, discountRate: 0.04 },
  { name: 'Corona Real', minNetSoles: 50000, discountRate: 0.06 },
];

export interface VolumeTier {
  minUnits: number;
  rate: number;
}

export const VOLUME_DISCOUNT_TIERS = [
  { minUnits: 36, rate: 0.05 },
  { minUnits: 12, rate: 0.03 },
  { minUnits: 1, rate: 0 },
] as const;

export const MANUAL_DISCOUNT_MAX_SELLER = 0.03;
export const LINE_MARGIN_MIN = 0.08;
export const QUOTE_DEFAULT_VALIDITY_DAYS = 7;

export const STAGE_INACTIVE_DAYS_BASE = 90;
export const STAGE_INACTIVE_FACTOR = 3;
export const STAGE_AT_RISK_DAYS_BASE = 30;
export const STAGE_AT_RISK_FACTOR = 1.5;
export const STAGE_SINGLE_PURCHASE_F_DAYS = 30;

export const EXPIRY_SOON_DAYS = 30;
export const NO_ROTATION_DAYS = 60;
export const AVERAGE_SALES_WINDOW_DAYS = 30;
export const REPLENISHMENT_DAYS = 7;
export const SAFETY_STOCK_DAYS = 3;

export const MERMA_REASONS = ['Rotura', 'Vencimiento', 'Faltante', 'Defecto', 'Degustación'] as const;

export const STOP_MOVEMENT_TYPES = [
  'Apertura de inventario',
  'Entrada por compra',
  'Devolución de cliente',
  'Ajuste positivo',
  'Anulación de venta',
] as const;

export const STOCK_IN_MOVEMENT_TYPES = STOP_MOVEMENT_TYPES;

export const OUT_MOVEMENT_TYPES = [
  'Venta',
  'Devolución a proveedor',
  'Ajuste negativo',
  'Merma',
] as const;

export const ROLE_PERMISSIONS = {
  Administrador: {
    viewCosts: 'all',
    viewMargins: true,
    manageClientsAndQuote: true,
    registerEntriesAndMermas: true,
    approveBelowMargin: true,
    changeSettings: true,
  },
  Vendedor: {
    viewCosts: 'none',
    viewMargins: false,
    manageClientsAndQuote: true,
    registerEntriesAndMermas: false,
    approveBelowMargin: false,
    changeSettings: false,
  },
  Almacén: {
    viewCosts: 'all',
    viewMargins: false,
    manageClientsAndQuote: false,
    registerEntriesAndMermas: true,
    approveBelowMargin: false,
    changeSettings: false,
  },
} as const;

export const DEFAULT_CONFIG = {
  igvRate: IGV_RATE,
  volumeDiscountTiers: VOLUME_DISCOUNT_TIERS.map((t) => ({ ...t })),
  loyaltyLevels: LOYALTY_LEVELS.map((l) => ({ ...l })),
  manualDiscountMaxSeller: MANUAL_DISCOUNT_MAX_SELLER,
  lineMarginMin: LINE_MARGIN_MIN,
  quoteValidityDays: QUOTE_DEFAULT_VALIDITY_DAYS,
  expirySoonDays: EXPIRY_SOON_DAYS,
  noRotationDays: NO_ROTATION_DAYS,
  replenishmentDays: REPLENISHMENT_DAYS,
  safetyStockDays: SAFETY_STOCK_DAYS,
};

export function toCentsFromConfig(soles: number): number {
  return solesToCents(soles);
}
