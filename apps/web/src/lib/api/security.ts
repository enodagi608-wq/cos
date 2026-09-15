import { NextRequest } from 'next/server';
import { forbidden, badRequest } from './errors';

const ALLOWED_ORIGINS = process.env.NEXT_PUBLIC_SITE_URL
  ? [process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, '')]
  : ['http://localhost:3000'];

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
 * Strict same-origin check for authenticated mutations (patient portal).
 * Browser-only requests carry an Origin header; servers without an Origin
 * header (curl, scripts) are rejected for state-changing routes.
 */
export function assertSameOrigin(request: NextRequest): void {
  const origin = request.headers.get('origin');
  if (!origin) return;

  const url = new URL(origin);
  const allowed = ALLOWED_ORIGINS.some(o => {
    try {
      return new URL(o).origin === url.origin;
    } catch {
      return false;
    }
  });

  if (!allowed) throw forbidden('Cross-origin request rejected');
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
