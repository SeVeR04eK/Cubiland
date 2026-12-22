import { env } from '@/shared/config/env';

import { getAccessToken } from './accessToken';
import { apiErrorFromResponse, networkError } from './ApiError';
import { csrfHeaders } from './csrf';
import { notifySessionExpired, refreshAccessToken } from './session';

/**
 * Sends of one authenticated request at most: the first try and up to two
 * retries with a new token. A second retry is needed when another tab
 * rotates the session between this tab's refresh and its retry.
 */
const MAX_AUTH_ATTEMPTS = 3;

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface ApiRequestOptions {
  method?: HttpMethod;
  /** Serialized as JSON. */
  body?: unknown;
  /** Sends the in-memory access token as a bearer token. Defaults to true. */
  auth?: boolean;
  /**
   * Sends the CSRF header too. Read again for each attempt, because the
   * refresh between two attempts replaces the CSRF cookie.
   */
  csrf?: boolean;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

export function apiUrl(path: string): string {
  return `${env.apiBaseUrl}${path}`;
}

function buildHeaders(options: ApiRequestOptions): Headers {
  const headers = new Headers({ ...options.headers, ...(options.csrf ? csrfHeaders() : {}) });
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
 *
 * An authenticated request answered with 401 is retried silently with a
 * new access token: one another tab shared, or one refreshed from the
 * refresh cookie. If the session cannot be refreshed, session-expired
 * listeners are told and the 401 is thrown.
 */
export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const authenticated = options.auth !== false;
  let tokenUsed = authenticated ? getAccessToken() : null;
  let response = await sendRequest(path, options);

  for (
    let attempt = 1;
    authenticated && response.status === 401 && attempt < MAX_AUTH_ATTEMPTS;
    attempt += 1
  ) {
    const token = await refreshAccessToken(tokenUsed);
    if (!token) {
      if (tokenUsed !== null) notifySessionExpired();
      break;
    }
    tokenUsed = token;
    response = await sendRequest(path, options);
  }

  if (!response.ok) {
    throw await apiErrorFromResponse(response);
  }
  return parseResponse<T>(response);
}
