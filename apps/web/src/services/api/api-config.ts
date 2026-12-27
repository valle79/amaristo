export const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8080/api/v1').replace(/\/+$/, '');

export const ACCESS_TOKEN_KEY = 'amaristo_access_token';
export const REFRESH_TOKEN_KEY = 'amaristo_refresh_token';
export const USER_KEY = 'amaristo_user';
export const SESSION_EXPIRED_EVENT = 'amaristo:session-expired';
export const REQUEST_TIMEOUT_MS = 30000;
