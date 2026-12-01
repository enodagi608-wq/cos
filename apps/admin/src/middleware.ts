import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

export async function middleware(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  const pathname = request.nextUrl.pathname;
  const isStaticOrLogin =
    pathname.startsWith('/login') ||
    pathname.startsWith('/api/auth/login') ||
    pathname.startsWith('/_next') ||
    pathname === '/favicon.ico';

  // Fail closed if auth configuration is missing
  if (!supabaseUrl || !supabaseAnonKey) {
    if (pathname.startsWith('/api')) {
      return NextResponse.json(
        { code: 'AUTH_UNCONFIGURED', message: 'Authentication service unavailable' },
        { status: 503 },
      );
    }
    if (!pathname.startsWith('/login')) {
      const url = request.nextUrl.clone();
      url.pathname = '/login';
      return NextResponse.redirect(url);
    }
    return supabaseResponse;
  }

  const supabase = createServerClient(
    supabaseUrl,
    supabaseAnonKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options?: Record<string, unknown> }[]) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isPublic = isStaticOrLogin || pathname.startsWith('/api');

  if (!user && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    return NextResponse.redirect(url);
  }

  if (user && !isPublic) {
    const { data: internalUser } = await supabase
      .from('users')
      .select('id')
      .eq('auth_uid', user.id)
      .maybeSingle();

    const platformStaff = internalUser
      ? (
          await supabase
            .from('platform_staff')
            .select('role')
            .eq('user_id', internalUser.id)
            .eq('status', 'active')
            .maybeSingle()
        ).data
      : null;

    const isStaff =
      platformStaff?.role === 'super_admin' || platformStaff?.role === 'support';

    if (!isStaff) {
      const url = request.nextUrl.clone();
      url.pathname = '/login';
      return NextResponse.redirect(url);
    }
  }

  return supabaseResponse;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
