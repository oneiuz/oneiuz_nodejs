import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PaymeClient } from '../client.js';
import { PaymeError, type PaymeRawTransaction } from '../types.js';
import { HttpError } from '@oneiuz/core';

// ---------------------------------------------------------------------------
// Mock @oneiuz/core's HttpClient so no real HTTP requests are made.
// ---------------------------------------------------------------------------

vi.mock('@oneiuz/core', async (importOriginal) => {
  const actual = (await importOriginal()) as typeof import('@oneiuz/core');

  class MockHttpClient {
    request = vi.fn();
  }

  return {
    ...actual,
    HttpClient: MockHttpClient,
  };
});

// ---------------------------------------------------------------------------
// Shared fixtures
// ---------------------------------------------------------------------------

const CONFIG = {
  merchantId: 'test-merchant',
  secretKey: 'test-secret',
  testMode: true,
} as const;

/** A minimal raw transaction returned by Payme's CheckTransaction. */
function makeRawTx(
  overrides: Partial<{
    id: string;
    state: 1 | 2 | -1 | -2;
    amount: number;
    create_time: number;
    perform_time: number;
    cancel_time: number;
  }> = {},
): { transaction: PaymeRawTransaction } {
  return {
    transaction: {
      id: overrides.id ?? 'payme_tx_001',
      account: { order_id: 'order_123', merchant_id: 'test-merchant' },
      amount: overrides.amount ?? 500_000,
      create_time: overrides.create_time ?? 1_700_000_000_000,
      perform_time: overrides.perform_time ?? 0,
      cancel_time: overrides.cancel_time ?? 0,
      state: overrides.state ?? 1,
    },
  };
}

/** Simulates a Payme JSONRPC error response. */
function makeRpcError(code: number, message: string) {
  return { id: 1, error: { code, message } };
}

// ---------------------------------------------------------------------------
// Helper to get the mock http.request fn from a PaymeClient instance
// ---------------------------------------------------------------------------

function getRequestMock(client: PaymeClient): ReturnType<typeof vi.fn> {
  // Access private http field via index notation for testing purposes.

  return (client as any).http.request as ReturnType<typeof vi.fn>;
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('PaymeClient', () => {
  describe('constructor', () => {
    it('throws ValidationError when merchantId is missing', () => {
      expect(
        () => new PaymeClient({ merchantId: '', secretKey: 'sec', testMode: true }),
      ).toThrow(/merchantId is required/);
    });

    it('throws ValidationError when secretKey is missing', () => {
      expect(
        () => new PaymeClient({ merchantId: 'mid', secretKey: '', testMode: true }),
      ).toThrow(/secretKey is required/);
    });

    it('constructs without error with valid config', () => {
      expect(() => new PaymeClient(CONFIG)).not.toThrow();
    });
  });

  // -------------------------------------------------------------------------
  // createTransaction
  // -------------------------------------------------------------------------

  describe('createTransaction', () => {
    let client: PaymeClient;
    let requestMock: ReturnType<typeof vi.fn>;

    beforeEach(() => {
      client = new PaymeClient(CONFIG);
      requestMock = getRequestMock(client);
    });

    it('throws ValidationError when amount is 0', async () => {
      await expect(
        client.createTransaction({
          amount: { amount: 0, currency: 'UZS' },
          orderId: 'o1',
        }),
      ).rejects.toThrow(/amount must be a positive integer/);
    });

    it('throws ValidationError when orderId is empty', async () => {
      await expect(
        client.createTransaction({
          amount: { amount: 1000, currency: 'UZS' },
          orderId: '',
        }),
      ).rejects.toThrow(/orderId is required/);
    });

    it('calls CreateTransaction then CheckTransaction RPC', async () => {
      // First call: CreateTransaction
      requestMock.mockResolvedValueOnce({
        id: 1,
        result: { transaction: 'payme_tx_001', create_time: 1_700_000_000_000, state: 1 },
      });
      // Second call: CheckTransaction (fetches full details)
      requestMock.mockResolvedValueOnce({ id: 2, result: makeRawTx() });

      const tx = await client.createTransaction({
        amount: { amount: 500_000, currency: 'UZS' },
        orderId: 'order_123',
      });

      expect(requestMock).toHaveBeenCalledTimes(2);

      const firstCallBody = requestMock.mock.calls[0]?.[2]?.body as { method: string };
      expect(firstCallBody.method).toBe('CreateTransaction');

      const secondCallBody = requestMock.mock.calls[1]?.[2]?.body as { method: string };
      expect(secondCallBody.method).toBe('CheckTransaction');

      expect(tx.status).toBe('pending');
      expect(tx.amount.amount).toBe(500_000);
    });

    it('throws PaymeError when Payme API returns RPC error', async () => {
      requestMock.mockResolvedValueOnce(makeRpcError(-31001, 'Transaction not found'));
      await expect(
        client.createTransaction({
          amount: { amount: 1000, currency: 'UZS' },
          orderId: 'o1',
        }),
      ).rejects.toThrow(PaymeError);
    });
  });

  // -------------------------------------------------------------------------
  // checkTransaction
  // -------------------------------------------------------------------------

  describe('checkTransaction', () => {
    let client: PaymeClient;
    let requestMock: ReturnType<typeof vi.fn>;

    beforeEach(() => {
      client = new PaymeClient(CONFIG);
      requestMock = getRequestMock(client);
    });

    it('throws ValidationError when id is empty', async () => {
      await expect(client.checkTransaction('')).rejects.toThrow(/id is required/);
    });

    it('returns a Transaction with status "pending" for state 1', async () => {
      requestMock.mockResolvedValueOnce({ id: 1, result: makeRawTx({ state: 1 }) });
      const tx = await client.checkTransaction('payme_tx_001');
      expect(tx.status).toBe('pending');
      expect(tx.id).toBe('payme_tx_001');
    });

    it('returns a Transaction with status "paid" for state 2', async () => {
      requestMock.mockResolvedValueOnce({
        id: 1,
        result: makeRawTx({ state: 2, perform_time: 1_700_001_000_000 }),
      });
      const tx = await client.checkTransaction('payme_tx_001');
      expect(tx.status).toBe('paid');
    });

    it('returns a Transaction with status "cancelled" for state -1', async () => {
      requestMock.mockResolvedValueOnce({
        id: 1,
        result: makeRawTx({ state: -1, cancel_time: 1_700_002_000_000 }),
      });
      const tx = await client.checkTransaction('payme_tx_001');
      expect(tx.status).toBe('cancelled');
    });

    it('throws PaymeError when RPC error is returned', async () => {
      requestMock.mockResolvedValueOnce(makeRpcError(-31003, 'Invalid transaction'));
      await expect(client.checkTransaction('bad-id')).rejects.toThrow(PaymeError);
    });

    it('includes meta with paymeId and state', async () => {
      requestMock.mockResolvedValueOnce({ id: 1, result: makeRawTx({ state: 2 }) });
      const tx = await client.checkTransaction('payme_tx_001');
      expect(tx.meta?.['paymeId']).toBe('payme_tx_001');
      expect(tx.meta?.['state']).toBe(2);
    });
  });

  // -------------------------------------------------------------------------
  // cancelTransaction
  // -------------------------------------------------------------------------

  describe('cancelTransaction', () => {
    let client: PaymeClient;
    let requestMock: ReturnType<typeof vi.fn>;

    beforeEach(() => {
      client = new PaymeClient(CONFIG);
      requestMock = getRequestMock(client);
    });

    it('throws ValidationError when id is empty', async () => {
      await expect(client.cancelTransaction('')).rejects.toThrow(/id is required/);
    });

    it('calls CancelTransaction RPC and returns cancelled transaction', async () => {
      requestMock.mockResolvedValueOnce({
        id: 1,
        result: makeRawTx({ state: -1, cancel_time: Date.now() }),
      });
      const tx = await client.cancelTransaction('payme_tx_001');

      const callBody = requestMock.mock.calls[0]?.[2]?.body as {
        method: string;
        params: { id: string; reason: number };
      };
      expect(callBody.method).toBe('CancelTransaction');
      expect(callBody.params.id).toBe('payme_tx_001');
      expect(callBody.params.reason).toBe(1); // default reason

      expect(tx.status).toBe('cancelled');
    });

    it('propagates HttpError from HttpClient', async () => {
      requestMock.mockRejectedValueOnce(
        new HttpError({
          message: 'Gateway error',
          status: 502,
          body: null,
          method: 'POST',
          url: 'https://test.paycom.uz/api/',
        }),
      );
      await expect(client.cancelTransaction('payme_tx_001')).rejects.toBeInstanceOf(
        HttpError,
      );
    });
  });
});
