import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';

interface ContactPayload {
  name: string;
  email: string;
  clinic_name?: string;
  phone?: string;
  message: string;
}

interface RateBucket {
  count: number;
  resetAt: number;
}

const CONTACT_WINDOW_MS = 60_000;
const CONTACT_MAX_REQUESTS = 10;
const contactBuckets = new Map<string, RateBucket>();

function getClientIp(request: NextRequest): string {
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

function isRateLimited(request: NextRequest): boolean {
  const ip = getClientIp(request);
  const now = Date.now();
  const bucket = contactBuckets.get(ip);

  if (!bucket || bucket.resetAt <= now) {
    contactBuckets.set(ip, { count: 1, resetAt: now + CONTACT_WINDOW_MS });
    return false;
  }

  bucket.count += 1;
  return bucket.count > CONTACT_MAX_REQUESTS;
}

function isSameOrigin(request: NextRequest): boolean {
  const secFetchSite = request.headers.get('sec-fetch-site');
  if (secFetchSite === 'cross-site') return false;

  const requestOrigin = request.nextUrl?.origin;
  const origin = request.headers.get('origin');
  if (!origin) return true;

  try {
    const parsedOrigin = new URL(origin).origin;
    if (requestOrigin && parsedOrigin === requestOrigin) return true;
    const allowed = [
      process.env.NEXT_PUBLIC_SITE_URL,
      process.env.NEXT_PUBLIC_APP_URL,
      process.env.ALLOWED_ORIGIN,
      'http://localhost:3002',
    ]
      .filter((v): v is string => Boolean(v && v.trim()))
      .map((v) => {
        try {
          return new URL(v.trim()).origin;
        } catch {
          return v.trim();
        }
      });
    return allowed.includes(parsedOrigin);
  } catch {
    return false;
  }
}

function isValidEmail(email: string): boolean {
  return email.length <= 255 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export async function POST(request: NextRequest) {
  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json({ code: 'FORBIDDEN', message: 'Cross-origin request rejected' }, { status: 403 });
    }

    const contentType = request.headers.get('content-type') ?? '';
    if (!contentType.toLowerCase().includes('application/json')) {
      return NextResponse.json({ code: 'BAD_REQUEST', message: 'Content-Type must be application/json' }, { status: 400 });
    }

    if (isRateLimited(request)) {
      return NextResponse.json({ code: 'RATE_LIMITED', message: 'Too many requests. Please wait before trying again.' }, { status: 429 });
    }

    const raw = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!raw || typeof raw !== 'object') {
      return NextResponse.json({ code: 'INVALID_JSON', message: 'Invalid JSON payload' }, { status: 400 });
    }

    // Reject bot honeypot submissions silently with error
    if (raw.website || raw.company) {
      return NextResponse.json({ code: 'VALIDATION_ERROR', message: 'Invalid form submission' }, { status: 400 });
    }

    const name = typeof raw.name === 'string' ? raw.name.trim() : '';
    const email = typeof raw.email === 'string' ? raw.email.trim().toLowerCase() : '';
    const clinicName = typeof raw.clinic_name === 'string' ? raw.clinic_name.trim() : '';
    const phone = typeof raw.phone === 'string' ? raw.phone.trim() : '';
    const message = typeof raw.message === 'string' ? raw.message.trim() : '';

    if (name.length < 2 || name.length > 120) {
      return NextResponse.json({ code: 'VALIDATION_ERROR', message: 'Please enter a valid full name (2-120 characters).' }, { status: 400 });
    }
    if (!isValidEmail(email)) {
      return NextResponse.json({ code: 'VALIDATION_ERROR', message: 'Please enter a valid work email.' }, { status: 400 });
    }
    if (clinicName.length > 120 || phone.length > 40) {
      return NextResponse.json({ code: 'VALIDATION_ERROR', message: 'Clinic name or phone number exceeds allowed length.' }, { status: 400 });
    }
    if (message.length < 10 || message.length > 4000) {
      return NextResponse.json({ code: 'VALIDATION_ERROR', message: 'Message must be between 10 and 4000 characters.' }, { status: 400 });
    }

    const payload: ContactPayload = {
      name,
      email,
      clinic_name: clinicName || undefined,
      phone: phone || undefined,
      message,
    };

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (supabaseUrl && serviceKey) {
      const response = await fetch(`${supabaseUrl.replace(/\/+$/, '')}/rest/v1/marketing_leads`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          Prefer: 'return=minimal',
        },
        body: JSON.stringify({
          name: payload.name,
          email: payload.email,
          clinic_name: payload.clinic_name ?? null,
          phone: payload.phone ?? null,
          message: payload.message,
          source: 'marketing_contact',
        }),
      });

      if (!response.ok) {
        return NextResponse.json({ code: 'STORAGE_ERROR', message: 'Unable to submit request right now.' }, { status: 500 });
      }

      return NextResponse.json({ ok: true, persisted: true }, { status: 201 });
    }

    return NextResponse.json({ ok: true, persisted: false }, { status: 200 });
  } catch {
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Unable to submit request right now.' }, { status: 500 });
  }
}
