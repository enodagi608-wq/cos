/**
 * WebCrypto helpers for webhook signature verification.
 * Edge-safe (no Node-specific APIs), testable pure functions.
 */

const encoder = new TextEncoder();

export type HashAlgorithm = 'SHA-256' | 'SHA-512';

export async function hmacHex(
  secret: string,
  data: string,
  algorithm: HashAlgorithm = 'SHA-256',
): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: algorithm },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(data));
  return bytesToHex(signature);
}

export async function hmacBase64(
  secret: string,
  data: string,
  algorithm: HashAlgorithm = 'SHA-256',
): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: algorithm },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(data));
  return bytesToBase64(signature);
}

/** Constant-time hex comparison to avoid timing side channels. */
export function timingSafeEqualHex(provided: string, expected: string): boolean {
  const length = Math.max(provided.length, expected.length);
  const left = provided.padEnd(length, '0');
  const right = expected.padEnd(length, '0');
  let diff = 0;
  for (let i = 0; i < length; i++) {
    diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  }
  return diff === 0;
}

/** Constant-time base64 comparison. */
export function timingSafeEqualBase64(provided: string, expected: string): boolean {
  const length = Math.max(provided.length, expected.length);
  const left = provided.padEnd(length, '0');
  const right = expected.padEnd(length, '0');
  let diff = 0;
  for (let i = 0; i < length; i++) {
    diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  }
  return diff === 0;
}

export function bytesToHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

export function bytesToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i] as number);
  }
  return btoa(binary);
}

/** Read a single header value (handles string or array header values). */
export function readHeader(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string | null {
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === name.toLowerCase()) {
      if (Array.isArray(value)) return value[0] ?? null;
      return value ?? null;
    }
  }
  return null;
}
