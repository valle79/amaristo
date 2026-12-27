import type { ApiErrorBody } from '@/types/api';

const DEFAULT_MESSAGES: Record<number, string> = {
  400: 'La solicitud contiene datos inválidos. Revise los campos e intente nuevamente.',
  401: 'Su sesión expiró o las credenciales son incorrectas.',
  403: 'No tiene permisos para realizar esta acción.',
  404: 'El recurso solicitado no existe.',
  409: 'La operación entra en conflicto con el estado actual del registro.',
  422: 'La operación no cumple una regla de negocio.',
  423: 'La cuenta está bloqueada temporalmente. Intente nuevamente en 15 minutos.',
  429: 'Demasiadas solicitudes. Espere un minuto antes de reintentar.',
  500: 'Ocurrió un error en el servidor. Intente nuevamente más tarde.',
  503: 'El servicio no está disponible en este momento.',
};

export class ApiClientError extends Error {
  readonly status: number;
  readonly error: string;
  readonly path: string;
  readonly fieldErrors: Record<string, string>;
  readonly friendlyMessage: string;
  readonly isNetworkError: boolean;

  constructor(params: {
    status: number;
    error: string;
    message: string;
    path: string;
    fieldErrors?: Record<string, string>;
    isNetworkError?: boolean;
  }) {
    super(params.message || DEFAULT_MESSAGES[params.status] || 'Ocurrió un error inesperado.');
    this.name = 'ApiClientError';
    this.status = params.status;
    this.error = params.error;
    this.path = params.path;
    this.fieldErrors = params.fieldErrors ?? {};
    this.isNetworkError = params.isNetworkError ?? false;
    this.friendlyMessage = this.isNetworkError
      ? 'No se pudo conectar con el servidor. Verifique que el backend esté en ejecución.'
      : DEFAULT_MESSAGES[params.status] || params.message || 'Ocurrió un error inesperado.';
  }

  static fromBody(status: number, body: unknown, path: string): ApiClientError {
    const parsed = body && typeof body === 'object' ? (body as Partial<ApiErrorBody>) : {};
    return new ApiClientError({
      status,
      error: parsed.error ?? 'Error',
      message: parsed.message ?? DEFAULT_MESSAGES[status] ?? 'Ocurrió un error inesperado.',
      path: parsed.path ?? path,
      fieldErrors: parsed.fieldErrors,
    });
  }

  static network(path: string, reason?: string): ApiClientError {
    return new ApiClientError({
      status: 0,
      error: 'NetworkError',
      message: reason || 'No se pudo conectar con el servidor.',
      path,
      isNetworkError: true,
    });
  }

  fieldError(name: string): string | undefined {
    if (this.fieldErrors[name]) return this.fieldErrors[name];
    const match = Object.entries(this.fieldErrors).find(([key]) => key.toLowerCase().endsWith(`.${name.toLowerCase()}`) || key.toLowerCase() === name.toLowerCase());
    return match?.[1];
  }
}

export function toErrorMessage(error: unknown): string {
  if (error instanceof ApiClientError) {
    return error.message || error.friendlyMessage;
  }
  if (error instanceof Error) return error.message;
  return 'Ocurrió un error inesperado.';
}
