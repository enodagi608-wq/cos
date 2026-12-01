import { NextRequest } from 'next/server';
import { tooManyRequests } from './errors';
import { getClientIp } from './utils';

interface Bucket {
  count: number;
  resetAt: number;
}

interface LoginFailureState {
  failures: number;
  windowResetAt: number;
  lockedUntil: number;
}

const store = new Map<string, Bucket>();
const loginFailures = new Map<string, LoginFailureState>();

const ONE_MINUTE = 60 * 1000;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_FAILURES = 5;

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

function normalizeEmailKey(email: string): string {
  return email.trim().toLowerCase().slice(0, 255);
}

function getThrottleKeys(request: NextRequest, email: string): string[] {
  const ip = getClientIp(request);
  const normalizedEmail = normalizeEmailKey(email);
  return [`ip:${ip}`, `acct:${normalizedEmail}`, `ip_acct:${ip}:${normalizedEmail}`];
}

export function checkLoginThrottle(request: NextRequest, email: string): {
  allowed: boolean;
  retryAfterSeconds: number;
} {
  const now = Date.now();
  let maxLockedUntil = 0;

  for (const key of getThrottleKeys(request, email)) {
    const state = loginFailures.get(key);
    if (!state) continue;

    if (state.lockedUntil > now && state.lockedUntil > maxLockedUntil) {
      maxLockedUntil = state.lockedUntil;
    } else if (state.windowResetAt <= now && state.lockedUntil <= now) {
      loginFailures.delete(key);
    }
  }

  if (maxLockedUntil > now) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((maxLockedUntil - now) / 1000)),
    };
  }

  return { allowed: true, retryAfterSeconds: 0 };
}

export function recordLoginFailure(request: NextRequest, email: string): void {
  const now = Date.now();

  for (const key of getThrottleKeys(request, email)) {
    const existing = loginFailures.get(key);
    const limitThreshold = key.startsWith('ip:') ? MAX_LOGIN_FAILURES * 2 : MAX_LOGIN_FAILURES;

    if (!existing || existing.windowResetAt <= now) {
      loginFailures.set(key, {
        failures: 1,
        windowResetAt: now + LOGIN_WINDOW_MS,
        lockedUntil: 0,
      });
      continue;
    }

    existing.failures += 1;
    if (existing.failures >= limitThreshold) {
      const exponent = Math.min(4, existing.failures - limitThreshold);
      const lockoutMs = Math.min(15 * ONE_MINUTE, 60 * 1000 * Math.pow(2, exponent));
      existing.lockedUntil = Math.max(existing.lockedUntil, now + lockoutMs);
      existing.windowResetAt = now + LOGIN_WINDOW_MS;
    }
  }
}

export function clearLoginFailures(request: NextRequest, email: string): void {
  const ip = getClientIp(request);
  const normalizedEmail = normalizeEmailKey(email);
  loginFailures.delete(`acct:${normalizedEmail}`);
  loginFailures.delete(`ip_acct:${ip}:${normalizedEmail}`);
}

export function cleanupRateLimitStore(maxAgeMs: number = 10 * ONE_MINUTE): void {
  const now = Date.now();
  for (const [k, bucket] of store) {
    if (bucket.resetAt <= now - maxAgeMs) store.delete(k);
  }
  for (const [k, state] of loginFailures) {
    if (state.windowResetAt <= now && state.lockedUntil <= now) {
      loginFailures.delete(k);
    }
  }
}

export function __resetRateLimiter(): void {
  store.clear();
  loginFailures.clear();
}

if (typeof setInterval !== 'undefined') {
  setInterval(() => cleanupRateLimitStore(), ONE_MINUTE).unref?.();
}
