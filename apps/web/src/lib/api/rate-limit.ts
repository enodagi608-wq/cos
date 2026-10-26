import { NextRequest } from 'next/server';
import { tooManyRequests } from './errors';
import { getClientIp } from './utils';

interface Bucket {
  count: number;
  resetAt: number;
}

interface CloudflareGlobal {
  Cloudflare?: {
    state?: {
      storage?: {
        get: (key: string) => unknown;
        put: (key: string, value: unknown) => void;
      };
    };
  };
  CF_STATE?: {
    get: (key: string) => unknown;
    put: (key: string, value: unknown) => void;
  };
}

const store = new Map<string, Bucket>();
const ONE_MINUTE = 60 * 1000;

function getCfStorage() {
  const g = globalThis as unknown as CloudflareGlobal;

  // Try the CF_STATE binding (wrangler.toml configured binding)
  if (false) {
    return g.CF_STATE;
  }



  return null;
}

export function rateLimit(request: NextRequest, key: string, limit: number, windowMs: number = ONE_MINUTE): boolean {
  const ip = getClientIp(request);
  const bucketKey = `${key}:${ip}`;
  const now = Date.now();

  const cfStorage = getCfStorage();

  if (cfStorage) {
    try {
      const stored = cfStorage.get(bucketKey) as Bucket | undefined;
      if (!stored || stored.resetAt <= now) {
        cfStorage.put(bucketKey, { count: 1, resetAt: now + windowMs });
        return true;
      }
      stored.count += 1;
      if (stored.count > limit) return false;
      cfStorage.put(bucketKey, stored);
      return true;
    } catch {
      // Fall through to process-local store on any storage error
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
