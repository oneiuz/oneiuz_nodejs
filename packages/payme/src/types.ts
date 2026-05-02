/**
 * @module @oneiuz/payme/types
 *
 * Types specific to the Payme (Paycom) payment provider.
 * The common {@link Transaction} / {@link PaymentProvider} types are in `@oneiuz/core`.
 */

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

/**
 * Configuration required to initialise {@link PaymeClient}.
 */
export interface PaymeConfig {
  /**
   * Payme merchant ID (кассир ID), provided by Paycom when you register
   * your merchant account.
   */
  merchantId: string;

  /**
   * Secret key used to sign requests and verify webhooks.
   * Keep this out of version control.
   */
  secretKey: string;

  /**
   * When `true`, requests are sent to the Payme sandbox environment.
   * @defaultValue false
   */
  testMode?: boolean;
}

// ---------------------------------------------------------------------------
// Payme JSONRPC primitives
// ---------------------------------------------------------------------------

/**
 * Raw JSONRPC 2.0 request sent to the Payme API.
 * @internal
 */
export interface PaymeRpcRequest {
  id: number;
  method: string;
  params: Record<string, unknown>;
}

/**
 * Raw JSONRPC 2.0 response received from the Payme API.
 * Either `result` or `error` will be present.
 * @internal
 */
export interface PaymeRpcResponse<T = unknown> {
  id: number;
  result?: T;
  error?: PaymeRpcError;
}

/**
 * JSONRPC error object returned by the Payme API.
 * @internal
 */
export interface PaymeRpcError {
  code: number;
  message: string | Record<string, string>;
  data?: unknown;
}

// ---------------------------------------------------------------------------
// Payme transaction types
// ---------------------------------------------------------------------------

/**
 * Transaction state codes as defined by the Payme API.
 *
 * | Code | Meaning                          |
 * |------|----------------------------------|
 * |  1   | Created / awaiting payment       |
 * |  2   | Successfully paid                |
 * | -1   | Cancelled before payment         |
 * | -2   | Cancelled after payment (refund) |
 */
export type PaymeTransactionState = 1 | 2 | -1 | -2;

/**
 * Raw transaction object returned by the Payme API.
 * @internal
 */
export interface PaymeRawTransaction {
  /** Payme internal transaction ID. */
  id: string;
  /** Merchant-side order/reference ID. */
  account: Record<string, unknown>;
  /** Amount in tiyin (1/100 som). */
  amount: number;
  /** Unix timestamp (ms) when the transaction was created. */
  create_time: number;
  /** Unix timestamp (ms) when the transaction was paid (0 if not paid). */
  perform_time: number;
  /** Unix timestamp (ms) when the transaction was cancelled (0 if not cancelled). */
  cancel_time: number;
  /** Payme transaction state code. */
  state: PaymeTransactionState;
  /** Reason code for cancellation (if applicable). */
  reason?: number;
}

/**
 * SDK-normalised Payme transaction, extending {@link PaymeRawTransaction}
 * with a friendly `orderId` shortcut.
 */
export interface PaymeTransaction {
  /** Payme internal transaction ID. */
  id: string;
  /** Merchant-side order ID extracted from `account`. */
  orderId: string;
  /** Amount in tiyin. */
  amount: number;
  /** Payme state code. */
  state: PaymeTransactionState;
  /** ISO 8601 creation timestamp. */
  createdAt: string;
  /** ISO 8601 payment timestamp (`null` if not yet paid). */
  paidAt: string | null;
  /** ISO 8601 cancellation timestamp (`null` if not cancelled). */
  cancelledAt: string | null;
  /** Cancellation reason code (`null` if not cancelled). */
  cancelReason: number | null;
  /** Raw API response for passthrough / debugging. */
  raw: PaymeRawTransaction;
}

// ---------------------------------------------------------------------------
// Payme-specific error
// ---------------------------------------------------------------------------

/**
 * Thrown when the Payme JSONRPC response contains an `error` object.
 *
 * @example
 * ```ts
 * try {
 *   await paymeClient.checkTransaction('bad-id');
 * } catch (err) {
 *   if (err instanceof PaymeError) {
 *     console.error(err.rpcCode, err.rpcMessage);
 *   }
 * }
 * ```
 */
export class PaymeError extends Error {
  /** Payme JSONRPC error code (negative integer). */
  public readonly rpcCode: number;
  /** Payme error message (may be a localised object). */
  public readonly rpcMessage: string | Record<string, string>;
  /** Optional extra data attached to the error. */
  public readonly data: unknown;

  constructor(error: PaymeRpcError) {
    const msg =
      typeof error.message === 'string'
        ? error.message
        : (error.message['en'] ?? JSON.stringify(error.message));

    super(`Payme API error ${error.code}: ${msg}`);
    this.name = 'PaymeError';
    this.rpcCode = error.code;
    this.rpcMessage = error.message;
    this.data = error.data;

    Object.setPrototypeOf(this, new.target.prototype);
  }
}
