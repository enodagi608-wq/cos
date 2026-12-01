import { createBrowserClient } from '@supabase/ssr';
import { createMockSupabaseClient } from './mock';

export function createClient(persistSession = true) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (
    !url ||
    !anonKey ||
    url.includes('your-project') ||
    url.includes('placeholder')
  ) {
    return createMockSupabaseClient() as unknown as ReturnType<typeof createBrowserClient>;
  }

  return createBrowserClient(url, anonKey, {
    isSingleton: persistSession,
    cookieOptions: {
      maxAge: persistSession ? 60 * 60 * 24 * 30 : undefined,
    },
  });
}
