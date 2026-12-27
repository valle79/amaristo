import { apiClient, buildQuery } from './api/api-client';
import type {
  CommunicationLogResponse,
  CommunicationResponse,
  MessageTemplateRequest,
  MessageTemplateResponse,
  PageResponse,
  QueryParams,
  SendCommunicationRequest,
} from '@/types/api';

export const communicationsService = {
  list: (params?: QueryParams) =>
    apiClient.get<PageResponse<CommunicationLogResponse>>(`/communications${buildQuery(params)}`),
  get: (id: string) => apiClient.get<CommunicationLogResponse>(`/communications/${id}`),
  send: (request: SendCommunicationRequest) => apiClient.post<CommunicationResponse>('/communications', request),
  listTemplates: (includeInactive = false) =>
    apiClient.get<MessageTemplateResponse[]>(`/message-templates${buildQuery({ includeInactive })}`),
  getTemplate: (id: string) => apiClient.get<MessageTemplateResponse>(`/message-templates/${id}`),
  createTemplate: (request: MessageTemplateRequest) =>
    apiClient.post<MessageTemplateResponse>('/message-templates', request),
  updateTemplate: (id: string, request: MessageTemplateRequest) =>
    apiClient.put<MessageTemplateResponse>(`/message-templates/${id}`, request),
  deleteTemplate: (id: string) => apiClient.delete<void>(`/message-templates/${id}`),
};
