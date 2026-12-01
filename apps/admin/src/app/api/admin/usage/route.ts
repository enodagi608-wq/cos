import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/admin/auth';
import { badRequest } from '@/lib/admin/errors';
import { USAGE_COUNTER_TYPES, USAGE_COUNTER_LABELS } from '@cos/shared';

export const runtime = 'nodejs';

const QUOTA_COLUMN: Record<string, string> = {
  appointments: '',
  storage_bytes: 'max_storage_mb',
  whatsapp_messages: 'monthly_whatsapp',
  sms_messages: 'monthly_sms',
  emails: 'monthly_emails',
  ai_credits: 'monthly_ai_credits',
};

const STORAGE_BYTES_PER_MB = 1024 * 1024;
const uuidSchema = z.string().uuid();

export async function GET(request: NextRequest) {
  try {
    const { supabase } = await requireAdmin();

    const url = new URL(request.url);
    const clinicId = url.searchParams.get('clinic_id');
    const counterType = url.searchParams.get('type');
    const days = Math.min(366, Math.max(1, parseInt(url.searchParams.get('days') ?? '30', 10) || 30));

    if (clinicId && !uuidSchema.safeParse(clinicId).success) {
      return badRequest('Invalid clinic ID');
    }

    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

    let query = supabase
      .from('usage_counters')
      .select('*')
      .gte('period_start', since)
      .order('period_start', { ascending: false })
      .limit(500);

    if (clinicId) query = query.eq('clinic_id', clinicId);
    if (counterType) query = query.eq('counter_type', counterType);

    const { data, error } = await query;
    if (error) return badRequest('Unable to load usage metrics');

    const [subscriptionsResult, plansResult] = await Promise.all([
      supabase.from('subscriptions').select('clinic_id, plan_id, status'),
      supabase.from('subscription_plans').select('*'),
    ]);

    const plans = new Map(
      (plansResult.data ?? []).map((p) => [p.id, p]),
    );

    const quotaByClinic = new Map<string, number | null>();
    for (const sub of subscriptionsResult.data ?? []) {
      const plan = plans.get(sub.plan_id);
      if (!plan || quotaByClinic.has(sub.clinic_id)) continue;
      const column = QUOTA_COLUMN[counterType ?? ''];
      const raw = column ? (plan[column as keyof typeof plan] as number | null) : null;
      quotaByClinic.set(sub.clinic_id, raw);
    }

    const labels = USAGE_COUNTER_LABELS as Record<string, string>;
    const rows = (data ?? []).map((row) => {
      const raw = quotaByClinic.get(row.clinic_id) ?? null;
      const maxValue =
        raw == null
          ? null
          : counterType === 'storage_bytes'
            ? raw * STORAGE_BYTES_PER_MB
            : raw;
      return {
        ...row,
        counter_label: labels[row.counter_type] ?? row.counter_type,
        max_value: maxValue,
      };
    });

    return NextResponse.json({
      data: rows,
      types: USAGE_COUNTER_TYPES,
      labels,
    });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
