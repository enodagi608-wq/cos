import { describe, it, expect, vi } from 'vitest';
import { badRequest, unauthorized, forbidden, notFound, conflict, tooManyRequests, internalError, fromZodError } from '../errors';
import { z } from 'zod';

vi.mock('next/server', () => ({
  NextResponse: {
    json: vi.fn((body: unknown, init?: { status?: number }) => ({
      body,
      status: init?.status ?? 200,
      json: async () => body,
    })),
  },
}));

describe('API error helpers', () => {
  it('badRequest returns 400', () => {
    const res = badRequest('Invalid input');
    expect(res.status).toBe(400);
  });

  it('unauthorized returns 401', () => {
    const res = unauthorized();
    expect(res.status).toBe(401);
  });

  it('forbidden returns 403', () => {
    const res = forbidden();
    expect(res.status).toBe(403);
  });

  it('notFound returns 404', () => {
    const res = notFound();
    expect(res.status).toBe(404);
  });

  it('conflict returns 409', () => {
    const res = conflict('Duplicate');
    expect(res.status).toBe(409);
  });

  it('tooManyRequests returns 429', () => {
    const res = tooManyRequests();
    expect(res.status).toBe(429);
  });

  it('internalError returns 500', () => {
    const res = internalError();
    expect(res.status).toBe(500);
  });

  it('fromZodError returns 400 with field details', () => {
    const schema = z.object({ name: z.string().min(1), age: z.number().min(0) });
    const result = schema.safeParse({ name: '', age: -1 });
    expect(result.success).toBe(false);
    if (!result.success) {
      const res = fromZodError(result.error);
      expect(res.status).toBe(400);
    }
  });

  it('error responses contain code and message', () => {
    const res = badRequest('Test');
    expect(res.body).toHaveProperty('code');
    expect(res.body).toHaveProperty('message');
  });
});
