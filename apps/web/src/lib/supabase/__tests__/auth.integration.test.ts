import { createClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';

const integrationEnabled = process.env.RUN_SUPABASE_AUTH_INTEGRATION === '1';

if (
  integrationEnabled &&
  (!process.env.COS_AUTH_TEST_EMAIL ||
    !process.env.COS_AUTH_TEST_PASSWORD ||
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
) {
  throw new Error(
    'Set COS_AUTH_TEST_EMAIL, COS_AUTH_TEST_PASSWORD, NEXT_PUBLIC_SUPABASE_URL, and NEXT_PUBLIC_SUPABASE_ANON_KEY to run the Supabase auth integration test.',
  );
}

(integrationEnabled ? describe : describe.skip)('Supabase auth integration', () => {
  it('signs in the configured test account', async () => {
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      },
    );

    const { data, error } = await supabase.auth.signInWithPassword({
      email: process.env.COS_AUTH_TEST_EMAIL!,
      password: process.env.COS_AUTH_TEST_PASSWORD!,
    });

    expect(error).toBeNull();
    expect(data.user?.email).toBe(process.env.COS_AUTH_TEST_EMAIL);
  });
});
