import type { QueryParams, TokenResponse } from '@/types/api';
import { API_BASE_URL, REQUEST_TIMEOUT_MS, SESSION_EXPIRED_EVENT } from './api-config';
import { ApiClientError } from './api-error';
import { tokenStore } from './token-store';

export interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  query?: QueryParams;
  skipAuth?: boolean;
  timeoutMs?: number;
}

export function buildQuery(params?: QueryParams): string {
  if (!params) return '';
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

export function resolveUrl(path: string, query?: QueryParams): string {
  const suffix = buildQuery(query);
  if (/^https?:\/\//i.test(path)) return `${path}${suffix}`;
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${cleanPath}${suffix}`;
}

function emitSessionExpired(): void {
  window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT));
}

export function clearSession(): void {
  tokenStore.clear();
  emitSessionExpired();
}

async function parseBody(response: Response): Promise<unknown> {
  if (response.status === 204) return null;
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function rawFetch(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw ApiClientError.network(url, 'La solicitud tardó demasiado tiempo. Verifique la conexión con el servidor.');
    }
    throw ApiClientError.network(url, 'No se pudo conectar con el servidor.');
  } finally {
    window.clearTimeout(timer);
  }
}

let refreshInFlight: Promise<string | null> | null = null;

async function performRefresh(): Promise<string | null> {
  const refreshToken = tokenStore.getRefreshToken();
  if (!refreshToken) {
    clearSession();
    return null;
  }

  try {
    const url = resolveUrl('/auth/refresh');
    const response = await rawFetch(
      url,
      {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      },
      REQUEST_TIMEOUT_MS,
    );
    const body = await parseBody(response);
    if (!response.ok) {
      throw ApiClientError.fromBody(response.status, body, url);
    }
    tokenStore.setSession(body as TokenResponse);
    return (body as TokenResponse).accessToken;
  } catch {
    clearSession();
    return null;
  }
}

export async function refreshAccessToken(): Promise<string | null> {
  if (!refreshInFlight) {
    refreshInFlight = performRefresh().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

async function executeRequest<T>(path: string, options: RequestOptions = {}, retry = false): Promise<T> {
  const { body, query, skipAuth = false, timeoutMs = REQUEST_TIMEOUT_MS, headers, ...rest } = options;
  const url = resolveUrl(path, query);
  const requestHeaders = new Headers(headers);
  requestHeaders.set('Accept', 'application/json');
  if (body !== undefined) requestHeaders.set('Content-Type', 'application/json');
  const accessToken = tokenStore.getAccessToken();
  if (!skipAuth && accessToken) {
    requestHeaders.set('Authorization', `Bearer ${accessToken}`);
  }

  const response = await rawFetch(
    url,
    {
      ...rest,
      headers: requestHeaders,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    },
    timeoutMs,
  );

  const parsed = await parseBody(response);

  if (!response.ok) {
    const error = ApiClientError.fromBody(response.status, parsed, url);
    const canRefresh =
      response.status === 401 &&
      !skipAuth &&
      !retry &&
      !path.includes('/auth/refresh') &&
      !path.includes('/auth/login') &&
      Boolean(tokenStore.getRefreshToken());

    if (canRefresh) {
      const newAccessToken = await refreshAccessToken();
      if (newAccessToken) {
        return executeRequest<T>(path, options, true);
      }
      throw error;
    }

    if (response.status === 401 && !skipAuth && !path.includes('/auth/login')) {
      clearSession();
    }
    throw error;
  }

  return parsed as T;
}

export const apiClient = {
  request: executeRequest,
  get: <T>(path: string, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    executeRequest<T>(path, { ...options, method: 'GET' }),
  post: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    executeRequest<T>(path, { ...options, method: 'POST', body }),
  put: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    executeRequest<T>(path, { ...options, method: 'PUT', body }),
  patch: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    executeRequest<T>(path, { ...options, method: 'PATCH', body }),
  delete: <T>(path: string, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    executeRequest<T>(path, { ...options, method: 'DELETE' }),
};
