import type { Cents } from '../value-objects/money';

export interface Product {
  id: string;
  category: string;
  name: string;
  brand: string;
  active: boolean;
  barcode?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Sku {
  id: string;
  productId: string;
  variant: string;
  presentation: string;
  unitsPerPack: number;
  code: string;
  priceCents: Cents;
  averageCostCents: Cents;
  minStock: number;
  optimalStock: number;
  active: boolean;
  barcode?: string;
  sourceRow?: number;
  sourceSheet?: string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type MovementType =
  | 'Apertura de inventario'
  | 'Entrada por compra'
  | 'Devolución de cliente'
  | 'Ajuste positivo'
  | 'Anulación de venta'
  | 'Venta'
  | 'Devolución a proveedor'
  | 'Ajuste negativo'
  | 'Merma';

export type MovementReason =
  | 'Apertura'
  | 'Rotura'
  | 'Vencimiento'
  | 'Faltante'
  | 'Defecto'
  | 'Degustación'
  | 'Compra'
  | 'Conteo'
  | 'Venta'
  | 'Anulación';

export interface Lot {
  id: string;
  skuId: string;
  code: string;
  expiresAt?: string;
  quantity: number;
  createdAt: string;
}

export interface Movement {
  id: string;
  date: string;
  skuId: string;
  lotId?: string;
  type: MovementType;
  quantity: number;
  unitCostCents: Cents;
  reason: MovementReason;
  document: string;
  user: string;
  note?: string;
}

export interface CatalogChange {
  field: string;
  before: string | number | boolean | null;
  after: string | number | boolean | null;
}

export interface CatalogAuditEntry {
  id: string;
  date: string;
  entityType: 'Producto' | 'SKU' | 'Importación' | 'Acción masiva';
  entityId: string;
  skuId?: string;
  action: 'Alta' | 'Edición' | 'Activación' | 'Desactivación' | 'Importación' | 'Actualización masiva';
  changes: CatalogChange[];
  user: string;
  document?: string;
}
