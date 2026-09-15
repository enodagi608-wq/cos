import { NextResponse } from 'next/server';
import { ZodError } from 'zod';

export function badRequest(message: string) {
  return NextResponse.json({ code: 'BAD_REQUEST', message }, { status: 400 });
}

export function notFound(message: string) {
  return NextResponse.json({ code: 'NOT_FOUND', message }, { status: 404 });
}

export function fromZodError(error: ZodError) {
  return NextResponse.json(
    {
      code: 'VALIDATION_ERROR',
      message: 'Invalid request payload',
      details: error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    },
    { status: 422 },
  );
}
