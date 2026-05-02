/**
 * @module @oneiuz/core/http-client
 *
 * A lightweight, production-ready HTTP client used by every provider package.
 *
 * Features:
 * - Configurable base URL, default headers, and per-request timeout
 * - Automatic retry with exponential backoff on 429 / 5xx responses
 * - AbortController-based timeouts
 * - Throws {@link HttpError} for non-2xx responses
 */

import { HttpError } from './errors.js';

// ---------------------------------------------------------------------------
// Configuration types
// ---------------------------------------------------------------------------

/**
 * Options passed to the {@link HttpClient} constructor.
 */
export interface HttpClientOptions {
  /** Base URL prepended to every relative `path` in {@link HttpClient.request}. */
  baseUrl: string;
  /**
   * Request timeout in milliseconds.
   * The request is aborted if the server does not respond within this window.
   * @defaultValue 30_000
   */
  timeout?: number;
  /**
   * Maximum number of times a request will be retried on transient errors
   * (HTTP 429 or 5xx status codes).
   * Set to `0` to disable retries.
   * @defaultValue 3
   */
  retries?: number;
  /**
   * Headers merged into every request. Per-request headers take precedence.
   * @example { Authorization: 'Bearer token123' }
   */
  headers?: Record<string, string>;
}

/**
 * Per-request options accepted by {@link HttpClient.request}.
 */
export interface RequestOptions {
  /** Request body. Objects are serialised to JSON automatically. */
  body?: unknown;
  /** Headers that override the client-level defaults for this request only. */
  headers?: Record<string, string>;
  /**
   * Override the instance-level timeout for this single request (ms).
   */
  timeout?: number;
  /** Query-string parameters appended to the URL. */
  query?: Record<string, string | number | boolean>;
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/** Minimum base delay for exponential backoff (ms). */
const BASE_DELAY_MS = 200;

/** Returns true for status codes that should trigger a retry. */
function isRetryable(status: number): boolean {
  return status === 429 || (status >= 500 && status <= 599);
}

/**
 * Computes exponential-backoff delay with full jitter.
 * Formula: random(0, min(cap, base * 2^attempt))
 */
function backoffMs(attempt: number, cap = 10_000): number {
  const ceiling = Math.min(cap, BASE_DELAY_MS * Math.pow(2, attempt));
  return Math.random() * ceiling;
}

/** Sleep for `ms` milliseconds. */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ---------------------------------------------------------------------------
// HttpClient
// ---------------------------------------------------------------------------

/**
 * Reusable HTTP client with retry, timeout, and base-URL support.
 *
 * Instantiate once per provider (or once per base URL) and share across calls.
 *
 * @example
 * ```ts
 * const client = new HttpClient({
 *   baseUrl: 'https://api.example.com',
 *   timeout: 10_000,
 *   retries: 2,
 *   headers: { Authorization: 'Bearer secret' },
 * });
 *
 * const data = await client.request<{ id: string }>('POST', '/orders', {
 *   body: { amount: 1000 },
 * });
 * ```
 */
export class HttpClient {
  private readonly baseUrl: string;
  private readonly timeout: number;
  private readonly retries: number;
  private readonly defaultHeaders: Record<string, string>;

  constructor(options: HttpClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/$/, ''); // strip trailing slash
    this.timeout = options.timeout ?? 30_000;
    this.retries = options.retries ?? 3;
    this.defaultHeaders = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...options.headers,
    };
  }

  /**
   * Performs an HTTP request with automatic retry on transient failures.
   *
   * @typeParam T - Expected shape of the successful response body.
   * @param method  - HTTP verb (`"GET"`, `"POST"`, `"PUT"`, `"DELETE"`, …).
   * @param path    - URL path relative to `baseUrl` (must start with `/`).
   * @param options - Optional body, headers, query params, and timeout override.
   * @returns Parsed JSON response cast to `T`.
   * @throws {@link HttpError} when the server returns a non-2xx status after
   *   all retries are exhausted, or when a network error occurs.
   */
  async request<T>(
    method: string,
    path: string,
    options: RequestOptions = {},
  ): Promise<T> {
    const url = this.buildUrl(path, options.query);
    const effectiveTimeout = options.timeout ?? this.timeout;
    const maxAttempts = this.retries + 1;

    let lastError: HttpError | undefined;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      if (attempt > 0) {
        await sleep(backoffMs(attempt - 1));
      }

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), effectiveTimeout);

      try {
        const response = await fetch(url, {
          method: method.toUpperCase(),
          headers: {
            ...this.defaultHeaders,
            ...options.headers,
          },
          ...(options.body !== undefined
            ? { body: JSON.stringify(options.body) }
            : {}),
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (response.ok) {
          // Parse body as JSON; fall back to text for non-JSON content types.
          const contentType = response.headers.get('content-type') ?? '';
          if (contentType.includes('application/json')) {
            return (await response.json()) as T;
          }
          return (await response.text()) as unknown as T;
        }

        // Non-2xx — parse body for error context then decide whether to retry.
        const body = await this.parseErrorBody(response);

        lastError = new HttpError({
          message: `HTTP ${response.status} ${response.statusText} — ${method.toUpperCase()} ${url}`,
          status: response.status,
          body,
          method: method.toUpperCase(),
          url,
        });

        if (!isRetryable(response.status)) {
          throw lastError;
        }

        // Honour Retry-After header when provided.
        const retryAfter = response.headers.get('retry-after');
        if (retryAfter !== null) {
          const seconds = parseInt(retryAfter, 10);
          if (!isNaN(seconds)) {
            await sleep(seconds * 1_000);
            continue;
          }
        }
      } catch (err) {
        clearTimeout(timeoutId);

        if (err instanceof HttpError) {
          // Re-throw non-retryable HTTP errors immediately.
          if (!isRetryable(err.status)) throw err;
          lastError = err;
          continue;
        }

        // AbortError = timeout; treat as retryable.
        if (err instanceof Error && err.name === 'AbortError') {
          lastError = new HttpError({
            message: `Request timed out after ${effectiveTimeout}ms — ${method.toUpperCase()} ${url}`,
            status: 0,
            body: null,
            method: method.toUpperCase(),
            url,
          });
          continue;
        }

        // Unknown network error — wrap and throw immediately (not retryable).
        throw new HttpError({
          message: `Network error: ${err instanceof Error ? err.message : String(err)}`,
          status: 0,
          body: null,
          method: method.toUpperCase(),
          url,
        });
      }
    }

    // Exhausted all retries.
    throw (
      lastError ??
      new HttpError({
        message: `Request failed after ${maxAttempts} attempts — ${method.toUpperCase()} ${url}`,
        status: 0,
        body: null,
        method: method.toUpperCase(),
        url,
      })
    );
  }

  // ---------------------------------------------------------------------------
  // Private helpers
  // ---------------------------------------------------------------------------

  /**
   * Builds a full URL from `path` and optional `query` parameters.
   */
  private buildUrl(
    path: string,
    query?: Record<string, string | number | boolean>,
  ): string {
    const base = this.baseUrl + (path.startsWith('/') ? path : `/${path}`);
    if (!query || Object.keys(query).length === 0) return base;

    const params = new URLSearchParams(
      Object.entries(query).map(([k, v]) => [k, String(v)]),
    );
    return `${base}?${params.toString()}`;
  }

  /**
   * Attempts to parse the response body as JSON; falls back to text.
   */
  private async parseErrorBody(response: Response): Promise<unknown> {
    try {
      return await response.json();
    } catch {
      return await response.text();
    }
  }
}
