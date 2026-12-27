import { apiClient, buildQuery } from './api/api-client';
import type {
  CreateQuoteRequest,
  ExpireQuotesResponse,
  PageResponse,
  QueryParams,
  QuoteResponse,
  UpdateQuoteStatusRequest,
} from '@/types/api';

export const quotesService = {
  list: (params?: QueryParams) => apiClient.get<PageResponse<QuoteResponse>>(`/quotes${buildQuery(params)}`),
  get: (id: string) => apiClient.get<QuoteResponse>(`/quotes/${id}`),
  create: (request: CreateQuoteRequest) => apiClient.post<QuoteResponse>('/quotes', request),
  updateStatus: (id: string, request: UpdateQuoteStatusRequest) =>
    apiClient.patch<QuoteResponse>(`/quotes/${id}/status`, request),
  expire: () => apiClient.post<ExpireQuotesResponse>('/quotes/expire'),
};
