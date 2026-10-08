/**
 * Typed fetch wrapper for the Issues API.
 *
 * - Sends session cookies (`credentials: "include"`).
 * - Adds an `X-Request-ID` header on every request.
 * - Parses the canonical `{ error: { code, message, request_id } }` envelope.
 * - Returns `undefined` for `204 No Content`.
 *
 * TanStack Query can use these functions directly; failures surface as
 * {@link ApiError}, which carries `status`/`code` for retry and messaging.
 */

const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080").replace(
  /\/+$/,
  "",
);
const API_PREFIX = "/api/v1";

export interface ApiErrorDetail {
  code: string;
  message: string;
  request_id?: string;
}

interface ApiErrorEnvelope {
  error: ApiErrorDetail;
}

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly requestId?: string;

  constructor(
    message: string,
    options: { code: string; status: number; requestId?: string },
  ) {
    super(message);
    this.name = "ApiError";
    this.code = options.code;
    this.status = options.status;
    this.requestId = options.requestId;
  }

  /** 401 — the session is missing or expired. */
  get isUnauthorized(): boolean {
    return this.status === 401;
  }

  /** 404 — the resource (or the endpoint itself) does not exist yet. */
  get isNotFound(): boolean {
    return this.status === 404;
  }

  /** Connectivity failure — the API was unreachable. */
  get isNetworkError(): boolean {
    return this.code === "network_error";
  }
}

export type QueryValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | ReadonlyArray<string | number | boolean>;

export interface ApiRequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  query?: Record<string, QueryValue>;
  body?: unknown;
  signal?: AbortSignal;
  headers?: Record<string, string>;
}

export function buildQueryString(query?: Record<string, QueryValue>): string {
  if (!query) return "";
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === "") continue;
    if (Array.isArray(value)) {
      if (value.length === 0) continue;
      params.set(key, value.join(","));
    } else {
      params.set(key, String(value));
    }
  }
  const serialized = params.toString();
  return serialized ? `?${serialized}` : "";
}

function buildUrl(path: string, query?: Record<string, QueryValue>): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE_URL}${API_PREFIX}${normalizedPath}${buildQueryString(query)}`;
}

function createRequestId(): string {
  const cryptoObj = globalThis.crypto;
  if (cryptoObj && typeof cryptoObj.randomUUID === "function") {
    return cryptoObj.randomUUID();
  }
  return `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function toApiError(status: number, payload: unknown): ApiError {
  if (payload && typeof payload === "object" && "error" in payload) {
    const envelope = payload as ApiErrorEnvelope;
    const detail = envelope.error;
    if (detail && typeof detail.message === "string") {
      return new ApiError(detail.message, {
        code: detail.code || `http_${status}`,
        status,
        requestId: detail.request_id,
      });
    }
  }
  return new ApiError(`Request failed with status ${status}`, {
    code: `http_${status}`,
    status,
  });
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const { method = "GET", query, body, signal, headers } = options;

  const requestHeaders: Record<string, string> = {
    Accept: "application/json",
    "X-Request-ID": createRequestId(),
    ...headers,
  };
  if (body !== undefined) {
    requestHeaders["Content-Type"] = "application/json";
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(path, query), {
      method,
      credentials: "include",
      signal,
      headers: requestHeaders,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    throw new ApiError(
      "Unable to reach the server. Check your connection and try again.",
      { code: "network_error", status: 0 },
    );
  }

  if (response.status === 204 || response.status === 205) {
    return undefined as T;
  }

  const text = await response.text();
  let payload: unknown = null;
  if (text.length > 0) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    throw toApiError(response.status, payload);
  }

  return payload as T;
}

/** Convenience helpers used by the typed endpoint modules. */
export const api = {
  get: <T>(path: string, options?: Omit<ApiRequestOptions, "method" | "body">) =>
    apiRequest<T>(path, { ...options, method: "GET" }),
  post: <T>(path: string, body?: unknown, options?: Omit<ApiRequestOptions, "method" | "body">) =>
    apiRequest<T>(path, { ...options, method: "POST", body }),
  patch: <T>(path: string, body?: unknown, options?: Omit<ApiRequestOptions, "method" | "body">) =>
    apiRequest<T>(path, { ...options, method: "PATCH", body }),
  put: <T>(path: string, body?: unknown, options?: Omit<ApiRequestOptions, "method" | "body">) =>
    apiRequest<T>(path, { ...options, method: "PUT", body }),
  delete: <T>(path: string, options?: Omit<ApiRequestOptions, "method" | "body">) =>
    apiRequest<T>(path, { ...options, method: "DELETE" }),
};

export { API_BASE_URL, API_PREFIX };
