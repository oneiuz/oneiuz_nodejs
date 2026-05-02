import { describe, it, expect } from 'vitest';
import { verifyWebhook } from '../webhook.js';

// ---------------------------------------------------------------------------
// Known fixture values for deterministic testing
// ---------------------------------------------------------------------------

const SECRET = 'my-secret-key';
// base64("Paycom:my-secret-key") = "UGF5Y29tOm15LXNlY3JldC1rZXk="
const VALID_AUTH = `Basic ${Buffer.from(`Paycom:${SECRET}`).toString('base64')}`;
const SAMPLE_BODY = JSON.stringify({
  id: 1,
  method: 'CheckPerformTransaction',
  params: {},
});

describe('verifyWebhook', () => {
  it('returns true for a valid secret and matching Authorization header', () => {
    expect(verifyWebhook(SECRET, SAMPLE_BODY, VALID_AUTH)).toBe(true);
  });

  it('returns false when the secret is wrong', () => {
    expect(verifyWebhook('wrong-secret', SAMPLE_BODY, VALID_AUTH)).toBe(false);
  });

  it('returns false when the Authorization header is missing', () => {
    expect(verifyWebhook(SECRET, SAMPLE_BODY, '')).toBe(false);
  });

  it('returns false when the secretKey is empty', () => {
    expect(verifyWebhook('', SAMPLE_BODY, VALID_AUTH)).toBe(false);
  });

  it('returns false when the header has wrong scheme (Bearer instead of Basic)', () => {
    const bearerHeader = `Bearer ${Buffer.from(`Paycom:${SECRET}`).toString('base64')}`;
    expect(verifyWebhook(SECRET, SAMPLE_BODY, bearerHeader)).toBe(false);
  });

  it('returns false when credentials are in wrong format (missing Paycom: prefix)', () => {
    const badAuth = `Basic ${Buffer.from(SECRET).toString('base64')}`;
    expect(verifyWebhook(SECRET, SAMPLE_BODY, badAuth)).toBe(false);
  });

  it('is not affected by the body content (body is not signed in Basic Auth)', () => {
    expect(verifyWebhook(SECRET, 'completely-different-body', VALID_AUTH)).toBe(true);
  });

  it('returns false for a tampered Authorization header (extra character)', () => {
    expect(verifyWebhook(SECRET, SAMPLE_BODY, VALID_AUTH + 'x')).toBe(false);
  });

  it('handles secrets with special characters', () => {
    const specialSecret = 'sec!@#$%^&*()_+ret';
    const specialAuth = `Basic ${Buffer.from(`Paycom:${specialSecret}`).toString('base64')}`;
    expect(verifyWebhook(specialSecret, SAMPLE_BODY, specialAuth)).toBe(true);
  });
});
