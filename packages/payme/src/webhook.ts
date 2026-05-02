/**
 * @module @oneiuz/payme/webhook
 *
 * Webhook signature verification for the Payme (Paycom) payment provider.
 *
 * Payme secures its webhooks using HTTP Basic Authentication.
 * The `Authorization` header sent by Payme contains:
 *
 * ```
 * Basic base64("Paycom:{secretKey}")
 * ```
 *
 * Callers should pass the raw `Authorization` header value and compare it
 * against the expected value derived from their `secretKey`.
 *
 * @example
 * ```ts
 * import { verifyWebhook } from '@oneiuz/payme';
 *
 * // Express / Fastify / Hono handler
 * app.post('/payme/webhook', (req, res) => {
 *   const authHeader = req.headers['authorization'] ?? '';
 *   const rawBody   = JSON.stringify(req.body);
 *
 *   if (!verifyWebhook(process.env.PAYME_SECRET_KEY!, rawBody, authHeader)) {
 *     return res.status(401).json({ error: 'Unauthorized' });
 *   }
 *   // Process verified webhook payload…
 *   res.json({ result: 'ok' });
 * });
 * ```
 */

/**
 * Verifies a Payme webhook request by checking the `Authorization` header.
 *
 * Payme sends an HTTP Basic Auth header where the credentials are:
 * `Paycom:{secretKey}` encoded as Base64.
 *
 * The `body` parameter is accepted for API symmetry and future HMAC support
 * (Payme does not currently sign the body, but callers should still validate
 * it is well-formed JSON before trusting its contents).
 *
 * @param secretKey  - Your Payme secret key (from the Payme merchant dashboard).
 * @param body       - Raw JSON string body of the webhook request (unused in
 *                     the current Basic-Auth scheme, included for future compatibility).
 * @param authHeader - Value of the incoming `Authorization` HTTP header.
 * @returns `true` if the header matches the expected credential; `false` otherwise.
 *
 * @example
 * ```ts
 * const valid = verifyWebhook('my-secret', rawBody, req.headers.authorization ?? '');
 * if (!valid) throw new Error('Forbidden');
 * ```
 */
export function verifyWebhook(
  secretKey: string,
  body: string,
  authHeader: string,
): boolean {
  if (!secretKey) return false;
  if (!authHeader) return false;

  // Build expected credential string: "Paycom:{secretKey}"
  const credentials = `Paycom:${secretKey}`;
  const expected = `Basic ${Buffer.from(credentials).toString('base64')}`;

  // Use a constant-time comparison to prevent timing attacks.
  return timingSafeEqual(authHeader, expected);
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/**
 * Constant-time string comparison to prevent timing-based attacks.
 *
 * Both strings are compared character-by-character without short-circuiting,
 * so the execution time is the same whether the strings match or not.
 *
 * Note: This is a pure-JS implementation. For production environments with
 * high security requirements, prefer `crypto.timingSafeEqual` on Buffers.
 *
 * @param a - First string.
 * @param b - Second string.
 * @returns `true` if `a === b`.
 * @internal
 */
function timingSafeEqual(a: string, b: string): boolean {
  // Lengths must match — but we still iterate to avoid early exit.
  let result = a.length === b.length ? 0 : 1;
  const len = Math.max(a.length, b.length);

  for (let i = 0; i < len; i++) {
    const ca = a.charCodeAt(i) || 0;
    const cb = b.charCodeAt(i) || 0;
    result |= ca ^ cb;
  }

  return result === 0;
}
