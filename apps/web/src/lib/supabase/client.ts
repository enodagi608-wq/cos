import { createBrowserClient } from '@supabase/ssr';

export function createClient(persistSession = true) {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          if (typeof document === 'undefined') return [];
          return document.cookie.split('; ').filter(Boolean).map((c) => {
            const [name, ...rest] = c.split('=');
            return { name: name!, value: decodeURIComponent(rest.join('=')) };
          });
        },
          setAll(cookiesToSet: { name: string; value: string; options?: Record<string, string> }[]) {
            cookiesToSet.forEach(({ name, value, options }) => {
              const segments: string[] = [
                `${name}=${encodeURIComponent(value)}`,
                'path=/',
                'SameSite=Lax',
              ];
              if (persistSession) {
                segments.push('max-age=2592000');
              }
              if (options?.secure || (typeof location !== 'undefined' && location.protocol === 'https:')) {
                segments.push('Secure');
              }
              document.cookie = segments.join('; ');
            });
          },
      },
    },
  );
}
