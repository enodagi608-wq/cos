import { NextResponse } from 'next/server';
import { getServiceClient } from '@/lib/supabase/service';

export const runtime = 'nodejs';

export async function GET() {
  const configured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY,
  );

  if (!configured) {
    return NextResponse.json({ data: [], configured: false });
  }

  try {
    const supabase = getServiceClient();
    const { data: plans, error } = await supabase
      .from('plans')
      .select('*, plan_prices(*), plan_features(*), plan_limits(*)')
      .eq('status', 'active')
      .order('sort_order', { ascending: true });

    if (error) throw error;

    const normalized = (plans ?? []).map((plan: Record<string, unknown>) => ({
      ...plan,
      prices: Array.isArray(plan.plan_prices)
        ? plan.plan_prices
        : Array.isArray(plan.prices)
          ? plan.prices
          : [],
      features: Array.isArray(plan.plan_features)
        ? plan.plan_features
        : Array.isArray(plan.features)
          ? plan.features
          : [],
      limits: Array.isArray(plan.plan_limits)
        ? plan.plan_limits
        : Array.isArray(plan.limits)
          ? plan.limits
          : [],
    }));

    return NextResponse.json({ data: normalized, configured: true });
  } catch {
    return NextResponse.json({ error: 'Failed to fetch plans' }, { status: 500 });
  }
}
