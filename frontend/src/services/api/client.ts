import { language } from '@/shared/i18n';
import { env } from '@/shared/config/env';

import { getAccessToken, getSessionEpoch } from './accessToken';
import { apiErrorFromResponse, networkError } from './ApiError';
import { csrfHeaders } from './csrf';
import { notifySessionExpired, refreshAccessToken } from './session';

/**
 * Sends of one authenticated request at most: the first try and up to two
 * retries with a new token. A second retry is needed when another tab
 * rotates the session between this tab's refresh and its retry.
 */
const MAX_AUTH_ATTEMPTS = 3;

/**
 * How long one request may take, its body included. Without a limit, a
 * server that never answers would leave a screen loading for good.
 */
export const REQUEST_TIMEOUT_MS = 30_000;

/**
 * The limit of requests whose late answer still matters. Well past any answer
 * a working server or proxy gives, so that it only ends dead connections.
 */
export const LATE_ANSWER_LIMIT_MS = 120_000;

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface ApiRequestOptions {
  method?: HttpMethod;
  /** Serialized as JSON, except for a file, which is sent as it is. */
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
  /**
   * Milliseconds before the request is aborted. Pass LATE_ANSWER_LIMIT_MS if
   * a late answer still matters, and limit the wait with withDeadline.
   */
  timeout?: number;
}

export function apiUrl(path: string): string {
  return `${env.apiBaseUrl}${path}`;
}

function serialize(body: unknown): BodyInit | undefined {
  if (body === undefined || body instanceof Blob) return body;
  return JSON.stringify(body);
}

function buildHeaders(options: ApiRequestOptions): Headers {
  const headers = new Headers({ ...options.headers, ...(options.csrf ? csrfHeaders() : {}) });
  headers.set('Accept', 'application/json');
  // Emails that the request leads to are written in it.
  headers.set('Accept-Language', language);
  if (options.body !== undefined) {
    headers.set(
      'Content-Type',
      options.body instanceof Blob ? options.body.type : 'application/json',
    );
  }
  const token = options.auth === false ? null : getAccessToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  return headers;
}

/**
 * A caller's own abort stays as it is; anything else is a network failure.
 * Judged by the signal, as browsers may report a timeout as an AbortError.
 */
function requestError(error: unknown, signal: AbortSignal | undefined): unknown {
  return signal?.aborted ? error : networkError(error);
}

function requestSignal({ signal, timeout = REQUEST_TIMEOUT_MS }: ApiRequestOptions): AbortSignal {
  const limit = AbortSignal.timeout(timeout);
  return signal ? AbortSignal.any([signal, limit]) : limit;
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
      body: serialize(options.body),
      // The refresh and CSRF cookies must travel with auth requests; include
      // also covers an API configured on another origin.
      credentials: 'include',
      signal: requestSignal(options),
    });
  } catch (error) {
    throw requestError(error, options.signal);
  }
}

/** Parses a successful response: JSON when there is a body, else undefined. */
export async function parseResponse<T>(response: Response, signal?: AbortSignal): Promise<T> {
  if (response.status === 204) return undefined as T;
  let text: string;
  try {
    text = await response.text();
  } catch (error) {
    throw requestError(error, signal);
  }
  return (text ? JSON.parse(text) : undefined) as T;
}

/**
 * Calls the API and returns the parsed JSON body. Throws ApiError for
 * non-2xx responses and for requests that never reached the server.
 *
 * An authenticated request answered with 401 is retried silently with a
 * new access token: one another tab shared, or one refreshed from the
 * refresh cookie. If the session cannot be refreshed, session-expired
 * listeners are told and the 401 is thrown. It is never retried once its
 * session has ended here: the next token may belong to another user.
 */
export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const authenticated = options.auth !== false;
  const epoch = getSessionEpoch();
  let tokenUsed = authenticated ? getAccessToken() : null;
  let response = await sendRequest(path, options);

  for (
    let attempt = 1;
    authenticated && response.status === 401 && attempt < MAX_AUTH_ATTEMPTS;
    attempt += 1
  ) {
    if (epoch !== getSessionEpoch()) break;
    const token = await refreshAccessToken(tokenUsed);
    if (!token) {
      if (tokenUsed !== null) notifySessionExpired();
      break;
    }
    if (epoch !== getSessionEpoch()) break;
    tokenUsed = token;
    response = await sendRequest(path, options);
  }

  if (!response.ok) {
    throw await apiErrorFromResponse(response);
  }
  return parseResponse<T>(response, options.signal);
}
