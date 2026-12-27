export type Role = 'Administrador' | 'Vendedor' | 'Almacén';

export interface PageResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  last: boolean;
}

export interface ApiErrorBody {
  timestamp: string;
  status: number;
  error: string;
  message: string;
  path: string;
  fieldErrors?: Record<string, string>;
}

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  enabled: boolean;
  createdAt: string;
}

export interface TokenResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  user: User;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RefreshRequest {
  refreshToken: string;
}

export interface HealthResponse {
  status: string;
  service: string;
  timestamp: string;
}

export interface CreateUserRequest {
  email: string;
  password: string;
  fullName: string;
  role: Role;
}

export interface UpdateUserRoleRequest {
  role: Role;
}

export interface UpdateUserStatusRequest {
  enabled: boolean;
}

export type DocumentType = 'DNI' | 'RUC';
export type ClientType = 'Bodega' | 'Minimarket' | 'Licorería' | 'Bar' | 'Restaurante' | 'Discoteca' | 'Eventos';
export type ClientStage = 'Prospecto' | 'Cotizado' | 'Nuevo' | 'Recurrente' | 'En riesgo' | 'Inactivo';
export type LoyaltyLevelName = 'Corona Bronce' | 'Corona Plata' | 'Corona Oro' | 'Corona Real';
export type CommunicationChannel = 'WhatsApp' | 'Instagram' | 'Facebook' | 'TikTok' | 'Email' | 'SMS' | 'Telefono';
export type InteractionType =
  | 'Llamada'
  | 'Visita'
  | 'Mensaje'
  | 'Nota'
  | 'Alta'
  | 'Cotización'
  | 'Envío'
  | 'Aprobación'
  | 'Rechazo'
  | 'Venta'
  | 'Anulación'
  | 'Cambio de etapa'
  | 'Cambio de nivel';

export interface ChannelPreference {
  channel: CommunicationChannel;
  optedIn: boolean;
  handle?: string;
}

export interface ClientRequest {
  reasonName: string;
  tradeName: string;
  documentType: DocumentType;
  documentNumber: string;
  type: ClientType;
  contactName: string;
  phone: string;
  district: string;
  seller: string;
  contactConsent?: boolean;
  notes?: string;
  preferredChannel?: CommunicationChannel;
  socialHandle?: string;
  active?: boolean;
  channels?: ChannelPreference[];
}

export interface ClientResponse {
  id: string;
  reasonName: string;
  tradeName: string;
  documentType: DocumentType;
  documentNumber: string;
  type: ClientType;
  contactName: string;
  phone: string;
  district: string;
  seller: string;
  contactConsent: boolean;
  stage: ClientStage;
  loyaltyLevel: LoyaltyLevelName;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  lastPurchaseAt?: string;
  lastContactAt?: string;
  nextFollowUpAt?: string;
  notes?: string;
  preferredChannel?: CommunicationChannel;
  channels?: ChannelPreference[];
  socialHandle?: string;
  netPurchases12mCents: number;
  nextLoyaltyLevel?: LoyaltyLevelName;
  missingCents?: number;
  suggestedAction?: string;
}

export interface UpdateChannelsRequest {
  contactConsent: boolean;
  channels?: ChannelPreference[];
  preferredChannel?: CommunicationChannel;
  socialHandle?: string;
}

export interface UpdateClientStatusRequest {
  active: boolean;
}

export interface InteractionRequest {
  type: InteractionType;
  note: string;
  nextFollowUpAt?: string;
}

export interface InteractionResponse {
  id: string;
  clientId: string;
  date: string;
  type: InteractionType;
  note: string;
  nextFollowUpAt?: string;
  automatic: boolean;
  createdByRole: Role;
}

export interface RecomputeStagesResponse {
  updated: number;
  referenceDate: string;
}

export interface ProductRequest {
  name: string;
  category: string;
  brand: string;
  barcode?: string;
  active?: boolean;
}

export interface ProductResponse {
  id: string;
  name: string;
  category: string;
  brand: string;
  barcode?: string;
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface InitialStockRequest {
  quantity: number;
  unitCostCents: number;
  lotCode?: string;
  expiresAt?: string;
}

export interface SkuRequest {
  presentation: string;
  variant?: string;
  unitsPerPack: number;
  priceCents: number;
  minStock?: number;
  optimalStock?: number;
  active?: boolean;
  barcode?: string;
  notes?: string;
  code?: string;
  initialStock?: InitialStockRequest;
}

export interface SkuResponse {
  id: string;
  productId: string;
  code: string;
  productName: string;
  category: string;
  brand: string;
  variant?: string;
  presentation: string;
  unitsPerPack: number;
  priceCents: number;
  averageCostCents?: number;
  minStock: number;
  optimalStock: number;
  active: boolean;
  barcode?: string;
  notes?: string;
  stock: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface BulkUpdateRequest {
  skuIds: string[];
  category?: string;
  brand?: string;
  priceCents?: number;
  minStock?: number;
  active?: boolean;
}

export interface BulkUpdateResponse {
  affectedProducts: number;
  affectedSkus: number;
}

export interface LotResponse {
  id: string;
  skuId: string;
  code: string;
  expiresAt?: string;
  quantity: number;
  createdAt: string;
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

export type ManualMovementType = Extract<
  MovementType,
  'Entrada por compra' | 'Devolución de cliente' | 'Ajuste positivo' | 'Ajuste negativo' | 'Devolución a proveedor' | 'Merma'
>;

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

export interface MovementRequest {
  skuId: string;
  type: ManualMovementType;
  quantity: number;
  unitCostCents: number;
  reason: MovementReason;
  document: string;
  note?: string;
  lotCode?: string;
  expiresAt?: string;
}

export interface MovementResponse {
  id: string;
  date: string;
  skuId: string;
  lotId?: string;
  type: MovementType;
  quantity: number;
  unitCostCents?: number;
  reason: MovementReason;
  document: string;
  user: string;
  note?: string;
}

export interface StockAlertResponse {
  skuId: string;
  code: string;
  type: 'Agotado' | 'Bajo mínimo' | 'Reponer pronto' | 'Por vencer' | 'Sin rotación';
  detail: string;
  suggestedPacks?: number;
}

export interface InventoryAlertsResponse {
  alerts: StockAlertResponse[];
  stockBySku: Record<string, number>;
}

export interface CatalogChange {
  field: string;
  before?: string | number | boolean | null;
  after?: string | number | boolean | null;
}

export interface CatalogAuditResponse {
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

export type ImportPolicy = 'omitir' | 'actualizar' | 'cancelar';

export interface ImportRow {
  rowNumber: number;
  sku?: string;
  name: string;
  brand: string;
  category: string;
  presentation: string;
  variant?: string;
  unitsPerPack: number;
  priceSoles: number;
  averageCostSoles?: number;
  minStock?: number;
  optimalStock?: number;
  barcode?: string;
  active?: boolean;
}

export interface ImportRequest {
  rows: ImportRow[];
  policy: ImportPolicy;
  allowNewCategoriesAndBrands?: boolean;
}

export interface ImportPreviewRow {
  rowNumber: number;
  status: 'valida' | 'rechazada' | 'omitida' | 'cancelada';
  action?: 'crear' | 'actualizar';
  code?: string;
  name?: string;
  category?: string;
  brand?: string;
  messages: string[];
  productId?: string;
  skuId?: string;
}

export interface ImportPreviewResponse {
  rows: ImportPreviewRow[];
  summary: {
    total: number;
    valid: number;
    rejected: number;
    toCreate: number;
    toUpdate: number;
    omitted: number;
    canceled: number;
    unknownCategories: string[];
    unknownBrands: string[];
  };
  aborted: boolean;
}

export interface ImportApplyResponse {
  created: number;
  updated: number;
  omitted: number;
  rejected: number;
  canceled: number;
  productsCreated: number;
  audits: number;
}

export type QuoteStatus = 'Borrador' | 'Enviada' | 'Aprobada' | 'Rechazada' | 'Vencida' | 'Convertida';

export interface CreateQuoteLineRequest {
  skuId: string;
  quantity: number;
  manualRate?: number;
}

export interface CreateQuoteRequest {
  clientId: string;
  status?: 'Borrador' | 'Enviada';
  notes?: string;
  manualReason?: string;
  lines: CreateQuoteLineRequest[];
}

export interface UpdateQuoteStatusRequest {
  status: 'Borrador' | 'Enviada' | 'Aprobada' | 'Rechazada';
  rejectReason?: string;
}

export interface QuoteLineResponse {
  id: string;
  skuId: string;
  code: string;
  productName: string;
  presentation: string;
  quantity: number;
  unitListPriceCents: number;
  unitCostCents?: number;
  volumeRate: number;
  loyaltyRate: number;
  manualRate: number;
  lineTotalCents: number;
  lineBaseCents: number;
  lineIgvCents: number;
  lineCostCents?: number;
  marginRate?: number;
}

export interface QuoteResponse {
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
  lines: QuoteLineResponse[];
  appliedRules: {
    volumeRate: number;
    loyaltyRate: number;
    manualRate: number;
    manualReason?: string;
  };
  totals: {
    subtotalCents: number;
    discountCents: number;
    totalCents: number;
    baseCents: number;
    igvCents: number;
    costCents?: number;
    marginRate?: number;
  };
  requiresAdminApproval: boolean;
  rejectReason?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExpireQuotesResponse {
  expired: number;
  referenceDate: string;
}

export type PaymentMethod = 'Efectivo' | 'Transferencia' | 'Yape/Plin' | 'Tarjeta';
export type SaleStatus = 'Confirmada' | 'Anulada';

export interface CreateSaleRequest {
  quoteId: string;
  paymentMethod: PaymentMethod;
  notes?: string;
}

export interface SaleLineResponse {
  id: string;
  skuId: string;
  code: string;
  productName: string;
  presentation: string;
  quantity: number;
  unitPriceCents: number;
  unitCostCents?: number;
  lineTotalCents: number;
  lineBaseCents: number;
  lineCostCents?: number;
}

export interface SaleResponse {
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
  lines: SaleLineResponse[];
  subtotalCents: number;
  discountCents: number;
  totalCents: number;
  baseCents: number;
  igvCents: number;
  costCents?: number;
  marginRate?: number;
  notes?: string;
  createdAt: string;
}

export type CommunicationStatus =
  | 'Pendiente'
  | 'Enviado al proveedor'
  | 'Entregado'
  | 'Leído'
  | 'Fallido'
  | 'Pendiente de integración'
  | 'Enviado (manual)'
  | 'Error';

export type CommunicationKind = 'quote' | 'sale' | 'stock_alert' | 'manual';

export interface SendCommunicationRequest {
  clientId: string;
  channel: CommunicationChannel;
  recipient?: string;
  templateId?: string;
  message?: string;
  subject?: string;
  quoteId?: string;
  saleId?: string;
  note?: string;
}

export interface CommunicationLogResponse {
  id: string;
  date: string;
  clientId: string;
  clientName: string;
  channel: CommunicationChannel;
  templateId?: string;
  subject?: string;
  message: string;
  recipient?: string;
  status: CommunicationStatus;
  quoteId?: string;
  saleId?: string;
  skuId?: string;
  productName?: string;
  kind?: CommunicationKind;
  user: string;
  role: Role;
  provider: string;
  externalId?: string;
  note?: string;
  error?: string;
}

export interface HandoffResponse {
  mode: 'deeplink' | 'copy';
  url?: string;
  instructions: string;
  provider: string;
}

export interface CommunicationResponse {
  log: CommunicationLogResponse;
  handoff: HandoffResponse;
}

export interface MessageTemplateRequest {
  name: string;
  channel: CommunicationChannel;
  subject?: string;
  body: string;
  active?: boolean;
}

export interface MessageTemplateResponse {
  id: string;
  name: string;
  channel: CommunicationChannel;
  subject?: string;
  body: string;
  active: boolean;
}

export interface DashboardIndicatorsResponse {
  ventasNetasCents: number;
  ventasNetasPreviousCents: number;
  margenBrutoCents?: number;
  margenBrutoRate?: number;
  ticketPromedioCents: number;
  mermasCents?: number;
  mermasRate?: number;
  stockValueCents?: number;
  agotados: number;
  bajoMinimo: number;
  porVencer: number;
  clientesNuevos: number;
  clientesEnRiesgo: number;
  clientesInactivos: number;
  cotizacionesEnviadas: number;
  cotizacionesConvertidas: number;
  topProductos: Array<{ skuId: string; code: string; units: number; solesCents: number }>;
  mermasPorMotivo: Array<{ reason: string; solesCents?: number; units: number }>;
  categoriaVentas: Array<{ category: string; solesCents: number }>;
}

export interface VolumeTier {
  minUnits: number;
  rate: number;
}

export interface LoyaltyLevelConfig {
  name: LoyaltyLevelName;
  minNetSoles: number;
  discountRate: number;
}

export interface ConfigRequest {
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

export interface ConfigResponse extends ConfigRequest {
  updatedAt?: string;
}

export interface QueryParams {
  page?: number;
  size?: number;
  sort?: string;
  search?: string;
  [key: string]: string | number | boolean | undefined | null;
}
