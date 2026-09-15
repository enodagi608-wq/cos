import { NextRequest } from 'next/server';
import { tooManyRequests } from './errors';
import { getClientIp } from './utils';

interface Bucket {
  count: number;
  resetAt: number;
}

/**
 * Sliding-window rate limiter using Cloudflare Workers bindings (Cloudflare).
 * Falls back to a process-local store when no Cloudflare binding is available.
 */

const store = new Map<string, Bucket>();
const CLOUDFLARE = typeof (globalThis as any).Cloudflare !== 'undefined';
const ONE_MINUTE = 60 * 1000;

export function rateLimit(request: NextRequest, key: string, limit: number, windowMs: number = ONE_MINUTE): boolean {
  const ip = getClientIp(request);
  const bucketKey = `${key}:${ip}`;
  const now = Date.now();

  if (CLOUDFLARE) {
    const cf = (globalThis as any).Cloudflare;
    const state = cf.state;
    if (state && state.storage) {
      const stored = state.storage.get(bucketKey) as Bucket | undefined;
      if (!stored || stored.resetAt <= now) {
        state.storage.put(bucketKey, { count: 1, resetAt: now + windowMs });
        return true;
      }
      stored.count += 1;
      if (stored.count > limit) return false;
      state.storage.put(bucketKey, stored);
      return true;
    }
  }

  const bucket = store.get(bucketKey);
  if (!bucket || bucket.resetAt <= now) {
    store.set(bucketKey, { count: 1, resetAt: now + windowMs });
    return true;
  }

  bucket.count += 1;
  if (bucket.count > limit) {
    return false;
  }
  return true;
}

export function rateLimitOrThrow(request: NextRequest, key: string, limit: number, windowMs?: number): void {
  if (!rateLimit(request, key, limit, windowMs)) {
    throw tooManyRequests('Too many requests. Please try again later.');
  }
}

export function cleanupRateLimitStore(maxAgeMs: number = 10 * ONE_MINUTE): void {
  const now = Date.now();
  for (const [k, bucket] of store) {
    if (bucket.resetAt <= now - maxAgeMs) store.delete(k);
  }
}

export function __resetRateLimiter(): void {
  store.clear();
}

if (typeof setInterval !== 'undefined') {
  setInterval(() => cleanupRateLimitStore(), ONE_MINUTE).unref?.();
}
