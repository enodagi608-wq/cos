import { NextRequest, NextResponse } from 'next/server';
import { getServiceClient } from '@/lib/supabase/service';
import { publicSearchSchema } from '@/lib/validators/public-booking';
import { fromZodError, internalError } from '@/lib/api/errors';
import { rateLimitOrThrow } from '@/lib/api/rate-limit';
import { publicSearch } from '@/lib/public/search';

export const runtime = 'nodejs';
export const revalidate = 60;

export async function GET(request: NextRequest) {
  try {
    rateLimitOrThrow(request, 'public-search', 60, 60_000);

    const url = new URL(request.url);
    const params = publicSearchSchema.safeParse(Object.fromEntries(url.searchParams));
    if (!params.success) return fromZodError(params.error);

    const { q, location, type, page, page_size } = params.data;
    const supabase = getServiceClient();

    const { results, total } = await publicSearch(supabase, {
      q,
      location,
      type,
      page,
      pageSize: page_size,
    });

    return NextResponse.json({ data: results, total, page, page_size });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
