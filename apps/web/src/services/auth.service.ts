import { apiClient } from './api/api-client';
import type { LoginRequest, RefreshRequest, TokenResponse, User } from '@/types/api';

export const authService = {
  login: (request: LoginRequest) => apiClient.post<TokenResponse>('/auth/login', request, { skipAuth: true }),
  refresh: (request: RefreshRequest) => apiClient.post<TokenResponse>('/auth/refresh', request, { skipAuth: true }),
  logout: (refreshToken: string) => apiClient.post<void>('/auth/logout', { refreshToken }, { skipAuth: true }),
  logoutAll: () => apiClient.post<void>('/auth/logout-all'),
  me: () => apiClient.get<User>('/auth/me'),
};
