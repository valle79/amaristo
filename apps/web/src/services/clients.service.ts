import { apiClient, buildQuery } from './api/api-client';
import type {
  ClientRequest,
  ClientResponse,
  InteractionRequest,
  InteractionResponse,
  PageResponse,
  QueryParams,
  RecomputeStagesResponse,
  UpdateChannelsRequest,
  UpdateClientStatusRequest,
} from '@/types/api';

export const clientsService = {
  list: (params?: QueryParams) => apiClient.get<PageResponse<ClientResponse>>(`/clients${buildQuery(params)}`),
  get: (id: string) => apiClient.get<ClientResponse>(`/clients/${id}`),
  create: (request: ClientRequest) => apiClient.post<ClientResponse>('/clients', request),
  update: (id: string, request: ClientRequest) => apiClient.put<ClientResponse>(`/clients/${id}`, request),
  updateChannels: (id: string, request: UpdateChannelsRequest) =>
    apiClient.patch<ClientResponse>(`/clients/${id}/channels`, request),
  updateStatus: (id: string, request: UpdateClientStatusRequest) =>
    apiClient.patch<ClientResponse>(`/clients/${id}/status`, request),
  listInteractions: (id: string) => apiClient.get<InteractionResponse[]>(`/clients/${id}/interactions`),
  addInteraction: (id: string, request: InteractionRequest) =>
    apiClient.post<InteractionResponse>(`/clients/${id}/interactions`, request),
  recomputeStages: () => apiClient.post<RecomputeStagesResponse>('/clients/recompute-stages'),
};
