import { NextRequest } from 'next/server';
import { tooManyRequests } from './errors';
import { getClientIp } from './utils';

interface Bucket {
  count: number;
  resetAt: number;
}

const store = new Map<string, Bucket>();

const ONE_MINUTE = 60 * 1000;

/**
 * In-memory sliding-window rate limiter.
 *
 * Suitable for single-instance deployments (Vercel). For multi-instance
 * production, pair with Cloudflare rate limiting at the edge (see audit).
 */
export function rateLimit(request: NextRequest, key: string, limit: number, windowMs: number = ONE_MINUTE): boolean {
  const ip = getClientIp(request);
  const bucketKey = `${key}:${ip}`;
  const now = Date.now();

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

/** Periodic cleanup to avoid unbounded memory growth. */
export function cleanupRateLimitStore(maxAgeMs: number = 10 * ONE_MINUTE): void {
  const now = Date.now();
  for (const [k, bucket] of store) {
    if (bucket.resetAt <= now - maxAgeMs) store.delete(k);
  }
}

/** Test-only: reset the store. */
export function __resetRateLimiter(): void {
  store.clear();
}

if (typeof setInterval !== 'undefined') {
  setInterval(() => cleanupRateLimitStore(), ONE_MINUTE).unref?.();
}
