import { NextRequest } from 'next/server';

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

export function getAdminClientIp(request: NextRequest): string {
  const cf = request.headers.get('cf-connecting-ip');
  if (cf && cf.trim()) return cf.trim();

  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }

  const real = request.headers.get('x-real-ip');
  if (real && real.trim()) return real.trim();

  return '127.0.0.1';
}

export function checkAdminRateLimit(
  request: NextRequest,
  key: string,
  limit: number,
  windowMs: number = ONE_MINUTE,
): boolean {
  const ip = getAdminClientIp(request);
  const bucketKey = `${key}:${ip}`;
  const now = Date.now();

  const bucket = store.get(bucketKey);
  if (!bucket || bucket.resetAt <= now) {
    store.set(bucketKey, { count: 1, resetAt: now + windowMs });
    return true;
  }

  bucket.count += 1;
  return bucket.count <= limit;
}

function normalizeEmailKey(email: string): string {
  return email.trim().toLowerCase().slice(0, 255);
}

function getThrottleKeys(request: NextRequest, email: string): string[] {
  const ip = getAdminClientIp(request);
  const normalized = normalizeEmailKey(email);
  return [`ip:${ip}`, `acct:${normalized}`, `ip_acct:${ip}:${normalized}`];
}

export function checkAdminLoginThrottle(
  request: NextRequest,
  email: string,
): { allowed: boolean; retryAfterSeconds: number } {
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

export function recordAdminLoginFailure(request: NextRequest, email: string): void {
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

export function clearAdminLoginFailures(request: NextRequest, email: string): void {
  const ip = getAdminClientIp(request);
  const normalized = normalizeEmailKey(email);
  loginFailures.delete(`acct:${normalized}`);
  loginFailures.delete(`ip_acct:${ip}:${normalized}`);
}

export function __resetAdminRateLimiter(): void {
  store.clear();
  loginFailures.clear();
}

if (typeof setInterval !== 'undefined') {
  setInterval(() => {
    const now = Date.now();
    for (const [k, b] of store) {
      if (b.resetAt <= now - 10 * ONE_MINUTE) store.delete(k);
    }
    for (const [k, s] of loginFailures) {
      if (s.windowResetAt <= now && s.lockedUntil <= now) loginFailures.delete(k);
    }
  }, ONE_MINUTE).unref?.();
}
