import { createBrowserClient } from '@supabase/ssr';

export function createClient(persistSession = true) {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      isSingleton: persistSession,
      cookieOptions: {
        maxAge: persistSession ? 60 * 60 * 24 * 30 : undefined,
      },
    },
  );
}
