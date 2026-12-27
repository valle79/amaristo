import { apiClient, buildQuery } from './api/api-client';
import type {
  BulkUpdateRequest,
  BulkUpdateResponse,
  CatalogAuditResponse,
  ImportApplyResponse,
  ImportPreviewResponse,
  ImportRequest,
  InventoryAlertsResponse,
  LotResponse,
  MovementRequest,
  MovementResponse,
  PageResponse,
  ProductRequest,
  ProductResponse,
  QueryParams,
  SkuRequest,
  SkuResponse,
  StatusRequest,
} from '@/types/api';

export const catalogService = {
  listProducts: (params?: QueryParams) => apiClient.get<PageResponse<ProductResponse>>(`/products${buildQuery(params)}`),
  getProduct: (id: string) => apiClient.get<ProductResponse>(`/products/${id}`),
  categories: () => apiClient.get<string[]>('/products/categories'),
  brands: () => apiClient.get<string[]>('/products/brands'),
  createProduct: (request: ProductRequest) => apiClient.post<ProductResponse>('/products', request),
  updateProduct: (id: string, request: ProductRequest) => apiClient.put<ProductResponse>(`/products/${id}`, request),
  updateProductStatus: (id: string, request: StatusRequest) =>
    apiClient.patch<ProductResponse>(`/products/${id}/status`, request),

  listSkus: (params?: QueryParams) => apiClient.get<PageResponse<SkuResponse>>(`/skus${buildQuery(params)}`),
  getSku: (id: string) => apiClient.get<SkuResponse>(`/skus/${id}`),
  createSku: (productId: string, request: SkuRequest) =>
    apiClient.post<SkuResponse>(`/products/${productId}/skus`, request),
  updateSku: (id: string, request: SkuRequest) => apiClient.put<SkuResponse>(`/skus/${id}`, request),
  updateSkuStatus: (id: string, request: StatusRequest) =>
    apiClient.patch<SkuResponse>(`/skus/${id}/status`, request),
  bulkUpdateSkus: (request: BulkUpdateRequest) => apiClient.post<BulkUpdateResponse>('/skus/bulk-update', request),

  listLots: (skuId?: string) => apiClient.get<LotResponse[]>(`/lots${buildQuery(skuId ? { skuId } : undefined)}`),
  listSkuLots: (skuId: string) => apiClient.get<LotResponse[]>(`/skus/${skuId}/lots`),
  listMovements: (params?: QueryParams) => apiClient.get<PageResponse<MovementResponse>>(`/movements${buildQuery(params)}`),
  listSkuMovements: (skuId: string, params?: QueryParams) =>
    apiClient.get<PageResponse<MovementResponse>>(`/skus/${skuId}/movements${buildQuery(params)}`),
  registerMovement: (request: MovementRequest) => apiClient.post<MovementResponse>('/movements', request),
  getAlerts: () => apiClient.get<InventoryAlertsResponse>('/inventory/alerts'),
  listAudit: (params?: QueryParams) => apiClient.get<PageResponse<CatalogAuditResponse>>(`/catalog/audit${buildQuery(params)}`),
  previewImport: (request: ImportRequest) => apiClient.post<ImportPreviewResponse>('/catalog/import/preview', request),
  applyImport: (request: ImportRequest) => apiClient.post<ImportApplyResponse>('/catalog/import/apply', request),
};
