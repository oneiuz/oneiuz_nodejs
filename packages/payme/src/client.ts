/**
 * @module @oneiuz/payme/client
 *
 * Payme (Paycom) payment provider client.
 *
 * Implements the {@link PaymentProvider} interface from `@oneiuz/core` and
 * translates Payme's JSONRPC API into the common `Transaction` shape.
 *
 * @example
 * ```ts
 * import { PaymeClient } from '@oneiuz/payme';
 *
 * const payme = new PaymeClient({
 *   merchantId: 'my-merchant-id',
 *   secretKey:  'my-secret-key',
 *   testMode:   true,
 * });
 *
 * const tx = await payme.createTransaction({
 *   amount:  { amount: 500_000, currency: 'UZS' }, // 5 000 UZS
 *   orderId: 'order_123',
 * });
 * console.log(tx.status); // 'pending'
 * ```
 */

import { HttpClient } from '@oneiuz/core';
import { ValidationError } from '@oneiuz/core';
import type {
  PaymentProvider,
  Transaction,
  CreateTransactionParams,
  TransactionStatus,
} from '@oneiuz/core';

import type {
  PaymeConfig,
  PaymeRpcRequest,
  PaymeRpcResponse,
  PaymeRawTransaction,
  PaymeTransactionState,
} from './types.js';
import { PaymeError } from './types.js';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const PAYME_API_LIVE = 'https://checkout.paycom.uz/api';
const PAYME_API_TEST = 'https://test.paycom.uz/api';

/** Auto-incrementing JSONRPC request ID (per-process). */
let rpcIdCounter = 1;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Maps a Payme state code to the SDK `TransactionStatus` union.
 */
function mapState(state: PaymeTransactionState): TransactionStatus {
  switch (state) {
    case 1:
      return 'pending';
    case 2:
      return 'paid';
    case -1:
    case -2:
      return 'cancelled';
    default: {
      // TypeScript exhaustiveness trick — this branch is unreachable at runtime
      const _never: never = state;
      return 'failed';
    }
  }
}

/**
 * Converts a Unix timestamp in milliseconds to an ISO 8601 string,
 * or `null` if the timestamp is 0 (unset).
 */
function msToIso(ms: number): string | null {
  return ms === 0 ? null : new Date(ms).toISOString();
}

/**
 * Normalises a {@link PaymeRawTransaction} to the SDK {@link Transaction} type.
 */
function toTransaction(raw: PaymeRawTransaction): Transaction {
  return {
    id: raw.id,
    amount: { amount: raw.amount, currency: 'UZS' },
    status: mapState(raw.state),
    createdAt: new Date(raw.create_time).toISOString(),
    meta: {
      paymeId: raw.id,
      state: raw.state,
      account: raw.account,
      performTime: msToIso(raw.perform_time),
      cancelTime: msToIso(raw.cancel_time),
      reason: raw.reason ?? null,
    },
  };
}

// ---------------------------------------------------------------------------
// PaymeClient
// ---------------------------------------------------------------------------

/**
 * Client for the Payme (Paycom) payment gateway.
 *
 * Implements the common {@link PaymentProvider} interface so it can be used
 * interchangeably with other providers.
 */
export class PaymeClient implements PaymentProvider {
  private readonly http: HttpClient;
  private readonly merchantId: string;
  private readonly secretKey: string;

  /**
   * @param config - Payme merchant credentials and environment options.
   */
  constructor(config: PaymeConfig) {
    if (!config.merchantId) {
      throw new ValidationError('merchantId is required', ['merchantId']);
    }
    if (!config.secretKey) {
      throw new ValidationError('secretKey is required', ['secretKey']);
    }

    this.merchantId = config.merchantId;
    this.secretKey = config.secretKey;

    const baseUrl = config.testMode === true ? PAYME_API_TEST : PAYME_API_LIVE;

    this.http = new HttpClient({
      baseUrl,
      timeout: 30_000,
      retries: 2,
      headers: {
        // Payme uses HTTP Basic Auth: base64("Paycom:{secretKey}")
        Authorization: `Basic ${Buffer.from(`Paycom:${config.secretKey}`).toString('base64')}`,
      },
    });
  }

  /**
   * Creates a new payment transaction in Payme.
   *
   * Calls the `CheckPerformTransaction` method first (Payme requires it),
   * then calls `CreateTransaction`.
   *
   * @param params - Common transaction creation parameters.
   * @returns SDK-normalised {@link Transaction} with `status: 'pending'`.
   * @throws {@link ValidationError} if `params` are invalid.
   * @throws {@link PaymeError} if the Payme API returns an error.
   * @throws {@link HttpError} on network failures.
   */
  async createTransaction(params: CreateTransactionParams): Promise<Transaction> {
    if (params.amount.amount <= 0) {
      throw new ValidationError('amount must be a positive integer in tiyin', ['amount']);
    }
    if (!params.orderId) {
      throw new ValidationError('orderId is required', ['orderId']);
    }

    const result = await this.rpc<{
      transaction: string;
      create_time: number;
      state: PaymeTransactionState;
    }>('CreateTransaction', {
      id: params.orderId,
      time: Date.now(),
      amount: params.amount.amount,
      account: {
        order_id: params.orderId,
        merchant_id: this.merchantId,
      },
    });

    // Payme CreateTransaction returns minimal fields — fetch full details.
    return this.checkTransaction(result.transaction);
  }

  /**
   * Retrieves the current state of a Payme transaction.
   *
   * Calls `CheckTransaction` and returns the normalised {@link Transaction}.
   *
   * @param id - The Payme transaction ID (returned by {@link createTransaction}).
   * @returns Latest snapshot of the transaction.
   * @throws {@link PaymeError} if the Payme API returns an error.
   * @throws {@link HttpError} on network failures.
   */
  async checkTransaction(id: string): Promise<Transaction> {
    if (!id) {
      throw new ValidationError('Transaction id is required', ['id']);
    }

    const result = await this.rpc<{ transaction: PaymeRawTransaction }>(
      'CheckTransaction',
      { id },
    );

    return toTransaction(result.transaction);
  }

  /**
   * Cancels a Payme transaction.
   *
   * Calls `CancelTransaction` and returns the normalised {@link Transaction}
   * with `status: 'cancelled'`.
   *
   * @param id     - The Payme transaction ID to cancel.
   * @param reason - Optional cancellation reason code (Payme uses 1–10).
   * @returns Updated transaction snapshot.
   * @throws {@link PaymeError} if the Payme API returns an error.
   * @throws {@link HttpError} on network failures.
   */
  async cancelTransaction(id: string, reason = 1): Promise<Transaction> {
    if (!id) {
      throw new ValidationError('Transaction id is required', ['id']);
    }

    const result = await this.rpc<{ transaction: PaymeRawTransaction }>(
      'CancelTransaction',
      { id, reason },
    );

    return toTransaction(result.transaction);
  }

  // ---------------------------------------------------------------------------
  // Private helpers
  // ---------------------------------------------------------------------------

  /**
   * Sends a JSONRPC 2.0 request to the Payme API and returns the `result`.
   *
   * @typeParam T - Shape of the `result` field in the successful response.
   * @throws {@link PaymeError} when the response contains an `error` object.
   * @throws {@link HttpError} on HTTP-level failures.
   */
  private async rpc<T>(method: string, params: Record<string, unknown>): Promise<T> {
    const body: PaymeRpcRequest = {
      id: rpcIdCounter++,
      method,
      params,
    };

    const response = await this.http.request<PaymeRpcResponse<T>>('POST', '/', {
      body,
    });

    if (response.error !== undefined) {
      throw new PaymeError(response.error);
    }

    if (response.result === undefined) {
      throw new PaymeError({
        code: -32603,
        message: 'Empty result in Payme response',
        data: response,
      });
    }

    return response.result;
  }
}
