import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { HttpClient } from '../http-client.js';
import { HttpError } from '../errors.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Factory to build a minimal fetch Response mock. */
function makeResponse(
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
): Response {
  const bodyStr = typeof body === 'string' ? body : JSON.stringify(body);
  const isJson =
    typeof body !== 'string' ||
    (headers['content-type'] ?? '').includes('application/json');

  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: String(status),
    headers: {
      get: (key: string) => {
        const normalized: Record<string, string> = {
          'content-type': isJson ? 'application/json' : 'text/plain',
          ...headers,
        };
        return normalized[key.toLowerCase()] ?? null;
      },
    },
    json: () => Promise.resolve(typeof body === 'string' ? body : body),
    text: () => Promise.resolve(bodyStr),
  } as unknown as Response;
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('HttpClient', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // -------------------------------------------------------------------------
  // Constructor & URL building
  // -------------------------------------------------------------------------

  describe('URL construction', () => {
    it('strips trailing slash from baseUrl', async () => {
      fetchMock.mockResolvedValueOnce(makeResponse(200, { ok: true }));
      const client = new HttpClient({ baseUrl: 'https://api.example.com/' });
      await client.request('GET', '/ping');
      expect(fetchMock).toHaveBeenCalledWith(
        'https://api.example.com/ping',
        expect.anything(),
      );
    });

    it('prepends / when path has no leading slash', async () => {
      fetchMock.mockResolvedValueOnce(makeResponse(200, { ok: true }));
      const client = new HttpClient({ baseUrl: 'https://api.example.com' });
      await client.request('GET', 'ping');
      expect(fetchMock).toHaveBeenCalledWith(
        'https://api.example.com/ping',
        expect.anything(),
      );
    });

    it('appends query parameters correctly', async () => {
      fetchMock.mockResolvedValueOnce(makeResponse(200, { ok: true }));
      const client = new HttpClient({ baseUrl: 'https://api.example.com' });
      await client.request('GET', '/search', { query: { q: 'hello', page: 2 } });
      const calledUrl = fetchMock.mock.calls[0]?.[0] as string;
      expect(calledUrl).toContain('q=hello');
      expect(calledUrl).toContain('page=2');
    });
  });

  // -------------------------------------------------------------------------
  // Successful requests
  // -------------------------------------------------------------------------

  describe('successful responses', () => {
    it('returns parsed JSON on 200', async () => {
      const payload = { id: 'txn_1', status: 'paid' };
      fetchMock.mockResolvedValueOnce(makeResponse(200, payload));
      const client = new HttpClient({ baseUrl: 'https://api.example.com' });
      const result = await client.request('GET', '/tx/1');
      expect(result).toEqual(payload);
    });

    it('sends request body serialised as JSON', async () => {
      fetchMock.mockResolvedValueOnce(makeResponse(201, { created: true }));
      const client = new HttpClient({ baseUrl: 'https://api.example.com' });
      await client.request('POST', '/tx', { body: { amount: 500 } });
      const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
      expect(init.body).toBe(JSON.stringify({ amount: 500 }));
    });

    it('merges default headers with per-request headers', async () => {
      fetchMock.mockResolvedValueOnce(makeResponse(200, {}));
      const client = new HttpClient({
        baseUrl: 'https://api.example.com',
        headers: { Authorization: 'Bearer abc' },
      });
      await client.request('GET', '/me', {
        headers: { 'X-Request-Id': '99' },
      });
      const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
      const headers = init.headers as Record<string, string>;
      expect(headers['Authorization']).toBe('Bearer abc');
      expect(headers['X-Request-Id']).toBe('99');
    });
  });

  // -------------------------------------------------------------------------
  // Error handling
  // -------------------------------------------------------------------------

  describe('error handling', () => {
    it('throws HttpError on 404', async () => {
      fetchMock.mockResolvedValueOnce(makeResponse(404, { error: 'not found' }));
      const client = new HttpClient({ baseUrl: 'https://api.example.com', retries: 0 });
      await expect(client.request('GET', '/missing')).rejects.toBeInstanceOf(HttpError);
    });

    it('HttpError carries status and body', async () => {
      fetchMock.mockResolvedValueOnce(makeResponse(422, { code: -32099 }));
      const client = new HttpClient({ baseUrl: 'https://api.example.com', retries: 0 });
      let caught: HttpError | undefined;
      try {
        await client.request('POST', '/pay');
      } catch (err) {
        if (err instanceof HttpError) caught = err;
      }
      expect(caught).toBeDefined();
      expect(caught!.status).toBe(422);
      expect(caught!.body).toEqual({ code: -32099 });
      expect(caught!.method).toBe('POST');
    });

    it('throws HttpError wrapping a network failure', async () => {
      fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
      const client = new HttpClient({ baseUrl: 'https://api.example.com', retries: 0 });
      await expect(client.request('GET', '/ping')).rejects.toBeInstanceOf(HttpError);
    });
  });

  // -------------------------------------------------------------------------
  // Retry logic
  // -------------------------------------------------------------------------

  describe('retry logic', () => {
    it('retries on 500 and succeeds on second attempt', async () => {
      fetchMock
        .mockResolvedValueOnce(makeResponse(500, 'server error'))
        .mockResolvedValueOnce(makeResponse(200, { ok: true }));

      const client = new HttpClient({
        baseUrl: 'https://api.example.com',
        retries: 1,
      });
      const result = await client.request('GET', '/ping');
      expect(result).toEqual({ ok: true });
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('retries on 429 and succeeds', async () => {
      fetchMock
        .mockResolvedValueOnce(makeResponse(429, 'too many requests'))
        .mockResolvedValueOnce(makeResponse(200, { data: 1 }));

      const client = new HttpClient({
        baseUrl: 'https://api.example.com',
        retries: 2,
      });
      const result = await client.request('POST', '/tx');
      expect(result).toEqual({ data: 1 });
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('throws after exhausting all retries', async () => {
      fetchMock.mockResolvedValue(makeResponse(503, 'unavailable'));
      const client = new HttpClient({
        baseUrl: 'https://api.example.com',
        retries: 2,
      });
      await expect(client.request('GET', '/ping')).rejects.toBeInstanceOf(HttpError);
      expect(fetchMock).toHaveBeenCalledTimes(3); // 1 initial + 2 retries
    });

    it('does NOT retry on 400 (non-retryable)', async () => {
      fetchMock.mockResolvedValueOnce(makeResponse(400, { error: 'bad request' }));
      const client = new HttpClient({
        baseUrl: 'https://api.example.com',
        retries: 3,
      });
      await expect(client.request('POST', '/bad')).rejects.toBeInstanceOf(HttpError);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });
});
