import type { Cents } from '../value-objects/money';
import type { Role } from './client';

export type PaymentMethod = 'Efectivo' | 'Transferencia' | 'Yape/Plin' | 'Tarjeta';
export type SaleStatus = 'Confirmada' | 'Anulada';

export interface SaleLine {
  id: string;
  skuId: string;
  code: string;
  productName: string;
  presentation: string;
  quantity: number;
  unitPriceCents: Cents;
  unitCostCents: Cents;
  lineTotalCents: Cents;
  lineBaseCents: Cents;
  lineCostCents: Cents;
}

export interface Sale {
  id: string;
  number: string;
  quoteId?: string;
  clientId: string;
  clientName: string;
  status: SaleStatus;
  soldAt: string;
  paymentMethod: PaymentMethod;
  seller: string;
  sellerRole: Role;
  lines: SaleLine[];
  subtotalCents: Cents;
  discountCents: Cents;
  totalCents: Cents;
  baseCents: Cents;
  igvCents: Cents;
  costCents: Cents;
  marginRate: number;
  notes?: string;
  createdAt: string;
}
