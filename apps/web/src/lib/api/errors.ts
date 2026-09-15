import { NextResponse } from 'next/server';
import { ZodError } from 'zod';

export interface ApiError {
  code: string;
  message: string;
  details?: Record<string, string[]>;
}

export function badRequest(message: string, details?: Record<string, string[]>) {
  return NextResponse.json({ code: 'BAD_REQUEST', message, details } satisfies ApiError, { status: 400 });
}

export function unauthorized(message = 'Unauthorized') {
  return NextResponse.json({ code: 'UNAUTHORIZED', message } satisfies ApiError, { status: 401 });
}

export function forbidden(message = 'Forbidden') {
  return NextResponse.json({ code: 'FORBIDDEN', message } satisfies ApiError, { status: 403 });
}

export function notFound(message = 'Not found') {
  return NextResponse.json({ code: 'NOT_FOUND', message } satisfies ApiError, { status: 404 });
}

export function conflict(message: string) {
  return NextResponse.json({ code: 'CONFLICT', message } satisfies ApiError, { status: 409 });
}

export function tooManyRequests(message = 'Rate limit exceeded') {
  return NextResponse.json({ code: 'RATE_LIMITED', message } satisfies ApiError, { status: 429 });
}

export function internalError(message = 'Internal server error') {
  return NextResponse.json({ code: 'INTERNAL_ERROR', message } satisfies ApiError, { status: 500 });
}

export function fromZodError(error: ZodError) {
  const details: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const path = issue.path.join('.');
    if (!details[path]) details[path] = [];
    details[path].push(issue.message);
  }
  return badRequest('Validation failed', details);
}
