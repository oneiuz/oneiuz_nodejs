/**
 * @module @oneiuz/core/errors
 *
 * Custom error hierarchy for the oneiuz.
 * All errors extend {@link SdkError} so callers can do a single
 * `instanceof SdkError` check and still access the `code` field.
 */

/**
 * Base error class for every error thrown by the SDK.
 * Includes a machine-readable `code` string so error types can be
 * discriminated without relying on `instanceof` alone.
 */
export class SdkError extends Error {
  /** Machine-readable error code, e.g. `"SDK_ERROR"`. */
  public readonly code: string;

  constructor(message: string, code: string) {
    super(message);
    this.name = 'SdkError';
    this.code = code;

    // Maintain proper prototype chain in environments that transpile classes.
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/**
 * Thrown when an HTTP request fails (non-2xx status code or network error).
 *
 * @example
 * ```ts
 * try {
 *   await client.request('GET', '/foo');
 * } catch (err) {
 *   if (err instanceof HttpError) {
 *     console.error(err.status, err.body);
 *   }
 * }
 * ```
 */
export class HttpError extends SdkError {
  /** HTTP status code returned by the server (e.g. 404, 500). */
  public readonly status: number;

  /** Raw response body. May be a parsed JSON object or a string. */
  public readonly body: unknown;

  /** HTTP method used in the original request (e.g. `"GET"`, `"POST"`). */
  public readonly method: string;

  /** Full URL of the original request. */
  public readonly url: string;

  constructor(params: {
    message: string;
    status: number;
    body: unknown;
    method: string;
    url: string;
  }) {
    super(params.message, 'HTTP_ERROR');
    this.name = 'HttpError';
    this.status = params.status;
    this.body = params.body;
    this.method = params.method;
    this.url = params.url;
  }
}

/**
 * Thrown when input data fails validation before being sent to an API.
 * The `fields` array lists the parameter names that are invalid.
 *
 * @example
 * ```ts
 * throw new ValidationError('Amount must be positive', ['amount']);
 * ```
 */
export class ValidationError extends SdkError {
  /** Names of the fields that failed validation. */
  public readonly fields: string[];

  constructor(message: string, fields: string[]) {
    super(message, 'VALIDATION_ERROR');
    this.name = 'ValidationError';
    this.fields = fields;
  }
}
