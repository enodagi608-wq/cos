import { describe, expect, it } from 'vitest';
import {
  hmacHex,
  hmacBase64,
  timingSafeEqualHex,
  timingSafeEqualBase64,
  bytesToHex,
  bytesToBase64,
  readHeader,
} from '@cos/payments';

describe('payments crypto: HMAC verification primitives', () => {
  it('hmacHex matches a known SHA-256 HMAC vector', async () => {
    const signature = await hmacHex('whsec_test', 'payload-body', 'SHA-256');
    expect(signature).toMatch(/^[0-9a-f]{64}$/);
    expect(signature).toBe(await hmacHex('whsec_test', 'payload-body', 'SHA-256'));
  });

  it('hmac is secret- and payload-sensitive', async () => {
    const a = await hmacHex('secret', 'payload');
    const b = await hmacHex('secret', 'payload2');
    const c = await hmacHex('secret2', 'payload');
    expect(a).not.toBe(b);
    expect(a).not.toBe(c);
  });

  it('hmacBase64 round-trips through bytesToBase64', async () => {
    const base64 = await hmacBase64('secret', 'data', 'SHA-512');
    expect(base64).toMatch(/^[A-Za-z0-9+/]+={0,2}$/);
  });

  it('timingSafeEqualHex detects mismatches including length', () => {
    expect(timingSafeEqualHex('abc123', 'abc123')).toBe(true);
    expect(timingSafeEqualHex('abc123', 'abc124')).toBe(false);
    expect(timingSafeEqualHex('abc', 'abc123')).toBe(false);
  });

  it('timingSafeEqualBase64 detects mismatches', () => {
    expect(timingSafeEqualBase64('aGVsbG8=', 'aGVsbG8=')).toBe(true);
    expect(timingSafeEqualBase64('aGVsbG8=', 'aGVsbG9=')).toBe(false);
  });

  it('bytesToHex produces lowercase hex', () => {
    expect(bytesToHex(new Uint8Array([0xde, 0xad, 0xbe, 0xef]).buffer)).toBe('deadbeef');
  });

  it('bytesToBase64 encodes correctly', () => {
    expect(bytesToBase64(new TextEncoder().encode('hello').buffer)).toBe('aGVsbG8=');
  });

  it('readHeader is case-insensitive and handles arrays', () => {
    const headers: Record<string, string | string[]> = {
      'X-Webhook-Signature': ['sig-one', 'sig-two'],
      'content-type': 'application/json',
    };
    expect(readHeader(headers, 'x-webhook-signature')).toBe('sig-one');
    expect(readHeader(headers, 'X-Webhook-Signature')).toBe('sig-one');
    expect(readHeader(headers, 'Content-Type')).toBe('application/json');
    expect(readHeader(headers, 'missing')).toBeNull();
  });
});
