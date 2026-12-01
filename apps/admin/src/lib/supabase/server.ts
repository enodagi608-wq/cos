import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

function createMockServerAdminClient() {
  const emptyList = { data: [], error: null, count: 0 };
  const emptySingle = { data: null, error: null };
  const makeBuilder = (single = false): unknown =>
    new Proxy(
      {},
      {
        get(_t, prop) {
          if (prop === 'then') {
            return (res?: (v: unknown) => unknown, rej?: (r: unknown) => unknown) =>
              Promise.resolve(single ? emptySingle : emptyList).then(res, rej);
          }
          if (prop === 'single' || prop === 'maybeSingle') return () => makeBuilder(true);
          if (typeof prop === 'string') return () => makeBuilder(single);
          return undefined;
        },
      },
    );

  return {
    auth: {
      getUser: async () => ({ data: { user: null }, error: null }),
      getSession: async () => ({ data: { session: null }, error: null }),
    },
    from: () => makeBuilder(false),
    rpc: async () => ({ data: null, error: { message: 'Supabase is not configured.' } }),
  };
}

export async function createServerSupabaseClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    return createMockServerAdminClient() as unknown as ReturnType<typeof createServerClient>;
  }

  const cookieStore = await cookies();
  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options?: Record<string, string> }[]) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Called inside Server Component render where cookies are read-only
        }
      },
    },
  });
}
