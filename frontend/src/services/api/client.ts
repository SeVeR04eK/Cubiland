import { env } from '@/shared/config/env';

import { getAccessToken } from './accessToken';
import { apiErrorFromResponse, networkError } from './ApiError';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface ApiRequestOptions {
  method?: HttpMethod;
  /** Serialized as JSON. */
  body?: unknown;
  /** Sends the in-memory access token as a bearer token. Defaults to true. */
  auth?: boolean;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

export function apiUrl(path: string): string {
  return `${env.apiBaseUrl}${path}`;
}

function buildHeaders(options: ApiRequestOptions): Headers {
  const headers = new Headers(options.headers);
  headers.set('Accept', 'application/json');
  if (options.body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }
  const token = options.auth === false ? null : getAccessToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  return headers;
}

/** Sends one request and returns the raw response; throws on network failure. */
export async function sendRequest(
  path: string,
  options: ApiRequestOptions = {},
): Promise<Response> {
  try {
    return await fetch(apiUrl(path), {
      method: options.method ?? 'GET',
      headers: buildHeaders(options),
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      // The refresh and CSRF cookies must travel with auth requests; include
      // also covers an API configured on another origin.
      credentials: 'include',
      signal: options.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw networkError(error);
  }
}

/** Parses a successful response: JSON when there is a body, else undefined. */
export async function parseResponse<T>(response: Response): Promise<T> {
  if (response.status === 204) return undefined as T;
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

/**
 * Calls the API and returns the parsed JSON body. Throws ApiError for
 * non-2xx responses and for requests that never reached the server.
 */
export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const response = await sendRequest(path, options);
  if (!response.ok) {
    throw await apiErrorFromResponse(response);
  }
  return parseResponse<T>(response);
}
