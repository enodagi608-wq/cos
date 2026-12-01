export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function GET(request: NextRequest) {
  const strict = new URL(request.url).searchParams.get('strict') === '1';
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;

  let database: 'connected' | 'unconfigured' | 'error' = 'unconfigured';

  if (supabaseUrl && supabaseKey) {
    try {
      const client = createClient(supabaseUrl, supabaseKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { error } = await client.from('plans').select('id').limit(1);
      database = error ? 'error' : 'connected';
    } catch {
      database = 'error';
    }
  }

  return NextResponse.json(
    {
      status: database === 'error' ? 'degraded' : 'ok',
      service: 'cos-web',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
      database,
    },
    { status: strict && database === 'error' ? 503 : 200 },
  );
}
