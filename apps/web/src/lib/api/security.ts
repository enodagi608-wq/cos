import { NextRequest } from 'next/server';
import { forbidden, badRequest } from './errors';

const CONFIGURED_ORIGINS = [
  process.env.NEXT_PUBLIC_SITE_URL,
  process.env.NEXT_PUBLIC_APP_URL,
  process.env.ALLOWED_ORIGIN,
  'http://localhost:3000',
]
  .filter((value): value is string => Boolean(value && value.trim()))
  .map((value) => {
    try {
      return new URL(value.trim()).origin;
    } catch {
      return value.trim().replace(/\/$/, '');
    }
  });

const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Dev-only: allow any loopback port so local testing is not tied to the configured port. */
function isLoopbackOrigin(origin: string): boolean {
  try {
    const url = new URL(origin);
    return (url.protocol === 'http:' || url.protocol === 'https:') && LOOPBACK_HOSTS.has(url.hostname);
  } catch {
    return false;
  }
}

function getCandidateServerOrigins(request: NextRequest): string[] {
  const candidates = new Set<string>();
  const proto =
    request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() ||
    request.nextUrl?.protocol?.replace(/:$/, '') ||
    'http';

  const addHost = (rawHost: string | null) => {
    const host = rawHost?.split(',')[0]?.trim();
    if (!host || !/^[a-z0-9.-]+(?::\d{1,5})?$/i.test(host)) return;
    try {
      const origin = new URL(`${proto}://${host}`).origin;
      candidates.add(origin);
    } catch {
      // Ignore malformed host header
    }
  };

  if (request.nextUrl?.origin) {
    candidates.add(request.nextUrl.origin);
  }
  addHost(request.headers.get('x-forwarded-host'));
  addHost(request.headers.get('host'));

  return Array.from(candidates);
}

function isTrustedOrigin(origin: string, serverOrigins: string[]): boolean {
  let parsedOrigin: string;
  try {
    parsedOrigin = new URL(origin).origin;
  } catch {
    throw forbidden('Invalid Origin header');
  }

  if (serverOrigins.includes(parsedOrigin)) {
    return true;
  }

  if (CONFIGURED_ORIGINS.includes(parsedOrigin)) {
    return true;
  }

  return !IS_PRODUCTION && isLoopbackOrigin(parsedOrigin);
}

/**
 * CSRF defense for public mutating endpoints: rejects cross-origin requests
 * that do not send a JSON content-type header.
 */
export function assertJsonRequest(request: NextRequest): void {
  const contentType = request.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().includes('application/json')) {
    throw badRequest('Content-Type must be application/json');
  }
}

/**
 * Strict same-origin check for authenticated mutations and login routes.
 * Handles malformed Origin headers safely, rejects cross-site Sec-Fetch-Site headers,
 * and falls back to Referer origin check when Origin is omitted.
 */
export function assertSameOrigin(request: NextRequest): void {
  const secFetchSite = request.headers.get('sec-fetch-site');
  if (secFetchSite === 'cross-site') {
    throw forbidden('Cross-origin request rejected');
  }

  const serverOrigins = getCandidateServerOrigins(request);
  const origin = request.headers.get('origin');
  if (origin) {
    if (!isTrustedOrigin(origin, serverOrigins)) {
      throw forbidden('Cross-origin request rejected');
    }
    return;
  }

  const referer = request.headers.get('referer');
  if (referer) {
    if (!isTrustedOrigin(referer, serverOrigins)) {
      throw forbidden('Cross-origin request rejected');
    }
  }
}

/**
 * Honeypot: a hidden field that real users never fill. Bots do.
 */
export function assertHoneypotEmpty(body: Record<string, unknown>): void {
  const honeypot = body['website'] ?? body['company'];
  if (honeypot !== undefined && honeypot !== '') {
    throw badRequest('Invalid form submission');
  }
}

/**
 * Sanitize user search strings interpolated into PostgREST `.or()` / `.ilike` filter expressions.
 */
export function sanitizePostgrestTerm(input: string | null | undefined, maxLength = 80): string {
  if (!input) return '';
  return input
    .trim()
    .replace(/[,().*%_\\'"`\[\]{};:\n\r\t]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

/**
 * Validate dynamic UUID parameters and throw clean 400 Bad Request on invalid syntax.
 */
export function assertUuid(value: string | null | undefined, fieldName = 'ID'): string {
  if (!value || !UUID_REGEX.test(value)) {
    throw badRequest(`Invalid ${fieldName}`);
  }
  return value;
}

/**
 * Validate avatar URLs to allow only safe relative image paths or HTTPS Supabase Storage URLs.
 */
export function isSafeAvatarUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 1000) return false;

  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//') && !/[\s<>"'`\\]/.test(trimmed);
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;

    const configuredSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (configuredSupabaseUrl) {
      try {
        if (parsed.origin === new URL(configuredSupabaseUrl).origin) {
          return true;
        }
      } catch {
        // Ignore malformed env var
      }
    }

    return parsed.hostname.endsWith('.supabase.co');
  } catch {
    return false;
  }
}
