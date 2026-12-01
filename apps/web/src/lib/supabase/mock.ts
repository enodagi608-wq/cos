type AuthCallback = (event: string, session: null) => void;

function createQueryBuilder(isSingle = false): unknown {
  const result = isSingle
    ? { data: null, error: null }
    : { data: [], error: null, count: 0 };

  const proxy: unknown = new Proxy(
    {},
    {
      get(_target, prop) {
        if (prop === 'then') {
          return (
            onFulfilled?: (value: unknown) => unknown,
            onRejected?: (reason: unknown) => unknown,
          ) => Promise.resolve(result).then(onFulfilled, onRejected);
        }
        if (prop === 'single' || prop === 'maybeSingle') {
          return () => createQueryBuilder(true);
        }
        if (typeof prop === 'string') {
          return () => proxy;
        }
        return undefined;
      },
    },
  );

  return proxy;
}

function createMockChannel() {
  const channel = {
    on: () => channel,
    subscribe: (cb?: (status: string) => void) => {
      if (typeof cb === 'function') {
        queueMicrotask(() => cb('SUBSCRIBED'));
      }
      return channel;
    },
    send: async () => 'ok' as const,
    track: async () => 'ok' as const,
    untrack: async () => 'ok' as const,
    presenceState: () => ({}),
    unsubscribe: async () => 'ok' as const,
  };
  return channel;
}

export function createMockSupabaseClient() {
  return {
    auth: {
      getUser: async () => ({ data: { user: null }, error: null }),
      getSession: async () => ({ data: { session: null }, error: null }),
      onAuthStateChange: (callback?: AuthCallback) => {
        if (typeof callback === 'function') {
          queueMicrotask(() => callback('INITIAL_SESSION', null));
        }
        return {
          data: {
            subscription: {
              unsubscribe: () => {},
            },
          },
        };
      },
      signInWithPassword: async () => ({
        data: { user: null, session: null },
        error: {
          message:
            'Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to enable authentication.',
        },
      }),
      signInWithOAuth: async () => ({
        data: { provider: 'google', url: null },
        error: { message: 'Supabase is not configured.' },
      }),
      signUp: async () => ({
        data: { user: null, session: null },
        error: { message: 'Supabase is not configured.' },
      }),
      signOut: async () => ({ error: null }),
      resetPasswordForEmail: async () => ({
        data: {},
        error: { message: 'Supabase is not configured.' },
      }),
      updateUser: async () => ({
        data: { user: null },
        error: { message: 'Supabase is not configured.' },
      }),
    },
    from: () => createQueryBuilder(false),
    rpc: async () => ({ data: null, error: { message: 'Supabase is not configured.' } }),
    channel: () => createMockChannel(),
    removeChannel: async () => 'ok' as const,
    removeAllChannels: async () => [],
    storage: {
      from: () => ({
        upload: async () => ({ data: null, error: { message: 'Supabase is not configured.' } }),
        getPublicUrl: () => ({ data: { publicUrl: '' } }),
        remove: async () => ({ data: null, error: null }),
      }),
    },
  };
}
