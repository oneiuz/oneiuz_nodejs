/**
 * @module @oneiuz/core
 *
 * Public API surface of the `@oneiuz/core` package.
 * Import everything you need from this single entry-point.
 *
 * @example
 * ```ts
 * import { HttpClient, SdkError, HttpError, ValidationError } from '@oneiuz/core';
 * import type { PaymentProvider, Transaction, Money, TransactionStatus } from '@oneiuz/core';
 * ```
 */

export { HttpClient } from './http-client.js';
export type { HttpClientOptions, RequestOptions } from './http-client.js';

export { SdkError, HttpError, ValidationError } from './errors.js';

export type {
  Currency,
  Money,
  TransactionStatus,
  Transaction,
  CreateTransactionParams,
  PaymentProvider,
} from './types.js';
