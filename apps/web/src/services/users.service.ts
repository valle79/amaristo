import { apiClient } from './api/api-client';
import type {
  CreateUserRequest,
  UpdateUserRoleRequest,
  UpdateUserStatusRequest,
  User,
} from '@/types/api';

export const usersService = {
  list: () => apiClient.get<User[]>('/users'),
  create: (request: CreateUserRequest) => apiClient.post<User>('/users', request),
  updateRole: (id: string, request: UpdateUserRoleRequest) => apiClient.patch<User>(`/users/${id}/role`, request),
  updateStatus: (id: string, request: UpdateUserStatusRequest) => apiClient.patch<User>(`/users/${id}/status`, request),
};
