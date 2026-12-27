import { apiClient, buildQuery } from './api/api-client';
import type { ConfigRequest, ConfigResponse, DashboardIndicatorsResponse, QueryParams } from '@/types/api';

export const dashboardService = {
  indicators: (params?: QueryParams) =>
    apiClient.get<DashboardIndicatorsResponse>(`/dashboard/indicators${buildQuery(params)}`),
};

export const configService = {
  get: () => apiClient.get<ConfigResponse>('/config'),
  update: (request: ConfigRequest) => apiClient.put<ConfigResponse>('/config', request),
};
