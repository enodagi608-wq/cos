import { NextResponse } from 'next/server';
import { getServiceClient } from '@/lib/supabase/service';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const supabase = getServiceClient();
    const { data: plans, error } = await supabase
      .from('plans')
      .select('*, plan_prices(*), plan_features(*), plan_limits(*)')
      .eq('status', 'active')
      .order('sort_order', { ascending: true });

    if (error) throw error;
    return NextResponse.json({ data: plans ?? [] });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to fetch plans' }, { status: 500 });
  }
}
