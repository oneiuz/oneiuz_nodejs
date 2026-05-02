/**
 * @module @oneiuz/core/types
 *
 * Shared types and interfaces used across all oneiuz packages.
 * Each payment-provider package must implement {@link PaymentProvider}.
 */

// ---------------------------------------------------------------------------
// Money & currency
// ---------------------------------------------------------------------------

/**
 * ISO 4217 currency code. Currently only UZS (Uzbek Som) is supported.
 * Amounts are always represented in the smallest unit (tiyin = 1/100 of som).
 */
export type Currency = 'UZS';

/**
 * Represents a monetary value in the smallest currency unit.
 *
 * @example
 * // 10 000 UZS = 1 000 000 tiyin
 * const price: Money = { amount: 1_000_000, currency: 'UZS' };
 */
export interface Money {
  /** Amount in the smallest currency unit (tiyin for UZS). */
  amount: number;
  /** ISO 4217 currency code. */
  currency: Currency;
}

// ---------------------------------------------------------------------------
// Transaction
// ---------------------------------------------------------------------------

/**
 * Possible lifecycle states of a payment transaction.
 *
 * - `pending`   – created but not yet confirmed by payer
 * - `paid`      – successfully paid
 * - `cancelled` – cancelled before payment completed
 * - `failed`    – payment attempted but failed
 */
export type TransactionStatus = 'pending' | 'paid' | 'cancelled' | 'failed';

/**
 * A normalised payment transaction returned by every {@link PaymentProvider}.
 * Provider-specific fields are carried in `meta`.
 */
export interface Transaction {
  /** Unique transaction identifier (SDK-normalised, not provider-specific). */
  id: string;
  /** Transaction amount. */
  amount: Money;
  /** Current lifecycle status. */
  status: TransactionStatus;
  /** ISO 8601 creation timestamp. */
  createdAt: string;
  /**
   * Arbitrary provider-specific metadata (e.g. Payme's `_id`, receipt URL).
   * May be `undefined` when the provider returns no extra data.
   */
  meta?: Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// PaymentProvider interface
// ---------------------------------------------------------------------------

/**
 * Parameters required to create a new payment transaction.
 */
export interface CreateTransactionParams {
  /** Amount to charge. */
  amount: Money;
  /**
   * Merchant-side order / reference identifier that the payment is for.
   * Passed through to the provider as-is.
   */
  orderId: string;
  /**
   * Short human-readable description shown to the payer (optional).
   * Provider support varies.
   */
  description?: string;
  /** Return URL to redirect the payer after payment (optional). */
  returnUrl?: string;
  /** Additional provider-specific parameters (optional). */
  params?: Record<string, unknown>;
}

/**
 * Common interface that every payment-provider client must implement.
 * This ensures interoperability: callers can depend on this interface
 * rather than a concrete provider class.
 *
 * @example
 * ```ts
 * function checkout(provider: PaymentProvider, orderId: string) {
 *   return provider.createTransaction({ amount: { amount: 1000, currency: 'UZS' }, orderId });
 * }
 * ```
 */
export interface PaymentProvider {
  /**
   * Creates a new payment transaction.
   *
   * @param params - Transaction creation parameters.
   * @returns The newly created {@link Transaction}.
   * @throws {@link HttpError} on API failure.
   * @throws {@link ValidationError} if `params` are invalid.
   */
  createTransaction(params: CreateTransactionParams): Promise<Transaction>;

  /**
   * Retrieves the current state of an existing transaction.
   *
   * @param id - The transaction ID returned by {@link createTransaction}.
   * @returns The latest {@link Transaction} snapshot.
   * @throws {@link HttpError} on API failure.
   */
  checkTransaction(id: string): Promise<Transaction>;

  /**
   * Cancels a transaction that has not yet been paid.
   *
   * @param id - The transaction ID to cancel.
   * @returns The updated {@link Transaction} with `status: 'cancelled'`.
   * @throws {@link HttpError} on API failure.
   */
  cancelTransaction(id: string): Promise<Transaction>;
}
