import { afterEach, describe, expect, it, vi } from 'vitest';
import { hasRecentAuthentication } from '../utils';

function fakeSupabase(claims: Record<string, unknown>) {
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  return {
    auth: {
      getSession: vi.fn().mockResolvedValue({
        data: { session: { access_token: `header.${payload}.signature` } },
        error: null,
      }),
    },
  } as never;
}

describe('hasRecentAuthentication', () => {
  afterEach(() => vi.useRealTimers());

  it('accepts a fresh auth_time claim', async () => {
    vi.useFakeTimers().setSystemTime(new Date('2026-10-25T12:00:00Z'));
    const supabase = fakeSupabase({ auth_time: Date.parse('2026-10-25T11:50:00Z') / 1000 });
    await expect(hasRecentAuthentication(supabase)).resolves.toBe(true);
  });

  it('accepts Supabase AMR authentication timestamps when auth_time is not present', async () => {
    vi.useFakeTimers().setSystemTime(new Date('2026-10-25T12:00:00Z'));
    const supabase = fakeSupabase({ amr: [
      { method: 'password', timestamp: Date.parse('2026-10-25T11:58:00Z') / 1000 },
      { method: 'token_refresh', timestamp: Date.parse('2026-10-25T12:00:00Z') / 1000 },
    ] });
    await expect(hasRecentAuthentication(supabase)).resolves.toBe(true);
  });

  it('does not treat token refresh as fresh user authentication', async () => {
    vi.useFakeTimers().setSystemTime(new Date('2026-10-25T12:00:00Z'));
    const supabase = fakeSupabase({ amr: [
      { method: 'password', timestamp: Date.parse('2026-10-25T11:30:00Z') / 1000 },
      { method: 'token_refresh', timestamp: Date.parse('2026-10-25T12:00:00Z') / 1000 },
    ] });
    await expect(hasRecentAuthentication(supabase)).resolves.toBe(false);
  });

  it('fails closed for malformed or missing authentication timestamps', async () => {
    await expect(hasRecentAuthentication(fakeSupabase({ amr: [] }))).resolves.toBe(false);
    const malformed = { auth: { getSession: vi.fn().mockResolvedValue({ data: { session: { access_token: 'bad' } }, error: null }) } } as never;
    await expect(hasRecentAuthentication(malformed)).resolves.toBe(false);
  });
});
