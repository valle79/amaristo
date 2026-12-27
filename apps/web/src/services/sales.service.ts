import { apiClient, buildQuery } from './api/api-client';
import type { CreateSaleRequest, PageResponse, QueryParams, SaleResponse } from '@/types/api';

export const salesService = {
  list: (params?: QueryParams) => apiClient.get<PageResponse<SaleResponse>>(`/sales${buildQuery(params)}`),
  get: (id: string) => apiClient.get<SaleResponse>(`/sales/${id}`),
  create: (request: CreateSaleRequest) => apiClient.post<SaleResponse>('/sales', request),
  cancel: (id: string) => apiClient.post<SaleResponse>(`/sales/${id}/cancel`),
};
