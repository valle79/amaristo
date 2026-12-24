import type { Cents } from '../value-objects/money';
import type { LoyaltyLevelName, Role } from './client';

export type QuoteStatus =
  | 'Borrador'
  | 'Enviada'
  | 'Aprobada'
  | 'Rechazada'
  | 'Vencida'
  | 'Convertida';

export interface QuoteDiscountRules {
  volumeRate: number;
  loyaltyRate: number;
  manualRate: number;
  manualReason?: string;
}

export interface QuoteLine {
  id: string;
  skuId: string;
  code: string;
  productName: string;
  presentation: string;
  quantity: number;
  unitListPriceCents: Cents;
  unitCostCents: Cents;
  volumeRate: number;
  loyaltyRate: number;
  manualRate: number;
  lineTotalCents: Cents;
  lineBaseCents: Cents;
  lineIgvCents: Cents;
  lineCostCents: Cents;
  marginRate: number;
}

export interface QuoteTotals {
  subtotalCents: Cents;
  discountCents: Cents;
  totalCents: Cents;
  baseCents: Cents;
  igvCents: Cents;
  costCents: Cents;
  marginRate: number;
}

export interface Quote {
  id: string;
  number: string;
  clientId: string;
  clientName: string;
  clientLoyaltyLevel: LoyaltyLevelName;
  status: QuoteStatus;
  issuedAt: string;
  validUntil: string;
  seller: string;
  sellerRole: Role;
  lines: QuoteLine[];
  appliedRules: QuoteDiscountRules;
  totals: QuoteTotals;
  requiresAdminApproval: boolean;
  rejectReason?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}
