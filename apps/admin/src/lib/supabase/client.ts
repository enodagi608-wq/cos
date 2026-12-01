import { createBrowserClient } from '@supabase/ssr';

function createMockAdminClient() {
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
      signInWithPassword: async () => ({ data: { user: null, session: null }, error: { message: 'Supabase is not configured.' } }),
      signOut: async () => ({ error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
    from: () => makeBuilder(false),
    rpc: async () => ({ data: null, error: { message: 'Supabase is not configured.' } }),
  };
}

export function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    return createMockAdminClient() as unknown as ReturnType<typeof createBrowserClient>;
  }
  return createBrowserClient(url, anonKey);
}
