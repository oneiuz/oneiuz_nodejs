/**
 * @module @oneiuz/payme
 *
 * Public API surface of the `@oneiuz/payme` package.
 *
 * @example
 * ```ts
 * import { PaymeClient, PaymeError, verifyWebhook } from '@oneiuz/payme';
 * import type { PaymeConfig, PaymeTransaction } from '@oneiuz/payme';
 * ```
 */

export { PaymeClient } from './client.js';
export { verifyWebhook } from './webhook.js';
export { PaymeError } from './types.js';

export type {
  PaymeConfig,
  PaymeTransaction,
  PaymeRawTransaction,
  PaymeTransactionState,
} from './types.js';
