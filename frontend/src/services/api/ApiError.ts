export interface ApiFieldError {
  field: string;
  message: string;
}

/** Status used for requests that never got an HTTP response. */
export const NETWORK_ERROR_STATUS = 0;

/**
 * A failed API call. Carries the backend's error envelope
 * (`{ error: { code, message, details } }`) when the response had one.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: ApiFieldError[];

  constructor(status: number, code: string, message: string, details: ApiFieldError[] = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }

  get isNetworkError(): boolean {
    return this.status === NETWORK_ERROR_STATUS;
  }

  /** The first message the backend gave for a field, if any. It is in English. */
  fieldError(field: string): string | undefined {
    return this.details.find((detail) => detail.field === field)?.message;
  }
}

interface ErrorEnvelope {
  error?: {
    code?: unknown;
    message?: unknown;
    details?: unknown;
  };
}

function parseDetails(value: unknown): ApiFieldError[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is ApiFieldError =>
      typeof item === 'object' &&
      item !== null &&
      typeof (item as ApiFieldError).field === 'string' &&
      typeof (item as ApiFieldError).message === 'string',
  );
}

/** Builds an ApiError from a failed response, tolerating non-JSON bodies. */
export async function apiErrorFromResponse(response: Response): Promise<ApiError> {
  let envelope: ErrorEnvelope | null = null;
  try {
    envelope = (await response.json()) as ErrorEnvelope;
  } catch {
    // A proxy error page or an empty body: fall back to the status alone.
  }
  const error = envelope?.error;
  const code = typeof error?.code === 'string' ? error.code : 'HTTP_ERROR';
  const message =
    typeof error?.message === 'string'
      ? error.message
      : `Request failed with status ${response.status}.`;
  return new ApiError(response.status, code, message, parseDetails(error?.details));
}

export function networkError(cause: unknown): ApiError {
  const error = new ApiError(
    NETWORK_ERROR_STATUS,
    'NETWORK_ERROR',
    'The server could not be reached.',
  );
  error.cause = cause;
  return error;
}
