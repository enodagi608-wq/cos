import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  assertAdminJsonRequest,
  assertAdminOrigin,
  requireAdmin,
  requireSuperAdmin,
} from '@/lib/admin/auth';
import { badRequest } from '@/lib/admin/errors';

export const runtime = 'nodejs';

const uuidSchema = z.string().uuid();

const LIMIT_KEYS = [
  'doctors',
  'staff_users',
  'patients',
  'appointments_per_month',
  'branches',
  'storage_mb',
  'notifications_per_month',
  'whatsapp_messages',
  'sms_messages',
  'ai_credits',
] as const;

const FEATURE_KEYS = [
  'appointments',
  'patients',
  'prescriptions',
  'invoices',
  'reports',
  'inventory',
  'multi_branch',
  'custom_roles',
  'data_export',
  'api_access',
] as const;

function sanitizeLimits(input: unknown): Array<{ resource_key: string; limit_value: number | null }> {
  if (!input || typeof input !== 'object') return [];
  const entries = Object.entries(input as Record<string, unknown>);
  const out: Array<{ resource_key: string; limit_value: number | null }> = [];
  for (const [key, val] of entries) {
    if (!LIMIT_KEYS.includes(key as (typeof LIMIT_KEYS)[number])) continue;
    if (val === null || val === '' || val === undefined) {
      out.push({ resource_key: key, limit_value: null });
    } else if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
      out.push({ resource_key: key, limit_value: Math.floor(val) });
    }
  }
  return out;
}

function sanitizeFeatures(input: unknown): Array<{ feature_key: string; enabled: boolean }> {
  if (!input || typeof input !== 'object') return [];
  const out: Array<{ feature_key: string; enabled: boolean }> = [];
  for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
    if (!FEATURE_KEYS.includes(key as (typeof FEATURE_KEYS)[number])) continue;
    if (typeof val === 'boolean') {
      out.push({ feature_key: key, enabled: val });
    }
  }
  return out;
}

export async function GET(request: NextRequest) {
  try {
    const { supabase } = await requireAdmin();
    const url = new URL(request.url);
    if (url.searchParams.get('legacy') === '1' || url.searchParams.get('all') === '1') {
      const { data, error } = await supabase
        .from('subscription_plans')
        .select('id, name, code, price_monthly, price_yearly, is_active, sort_order')
        .order('sort_order', { ascending: true });
      if (error) return badRequest('Unable to load subscription plans');
      return NextResponse.json({ data: data ?? [] });
    }

    const { data, error } = await supabase
      .from('plans')
      .select('*, plan_prices(*), plan_features(*), plan_limits(*)')
      .order('sort_order', { ascending: true });
    if (error) return badRequest('Unable to load plans');
    return NextResponse.json({ data: data ?? [] });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Failed to fetch plans' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    assertAdminOrigin(request);
    assertAdminJsonRequest(request);
    const { supabase, internalUserId } = await requireSuperAdmin();

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return badRequest('Invalid JSON body');
    if (
      typeof body.name !== 'string' ||
      typeof body.slug !== 'string' ||
      !body.name.trim() ||
      !body.slug.trim() ||
      body.name.trim().length > 80 ||
      !/^[a-z0-9_-]{2,60}$/i.test(body.slug.trim())
    ) {
      return badRequest('Valid plan name and slug are required');
    }

    const normalizedStatus =
      body.status === 'hidden' || body.status === 'inactive'
        ? 'hidden'
        : body.status === 'archived'
          ? 'archived'
          : 'active';

    const { data, error } = await supabase
      .from('plans')
      .insert({
        name: body.name.trim(),
        slug: body.slug.trim().toLowerCase(),
        description: typeof body.description === 'string' ? body.description.slice(0, 500) : null,
        description_ar: typeof body.description_ar === 'string' ? body.description_ar.slice(0, 500) : null,
        status: normalizedStatus,
        trial_days:
          typeof body.trial_days === 'number' && body.trial_days >= 0 && body.trial_days <= 365
            ? Math.floor(body.trial_days)
            : 14,
        is_popular: Boolean(body.is_popular),
        sort_order: typeof body.sort_order === 'number' ? Math.floor(body.sort_order) : 0,
        created_by: internalUserId,
        updated_by: internalUserId,
      })
      .select()
      .single();

    if (error || !data) return badRequest('Could not create plan');

    const monthlyPrice =
      typeof body.monthly_price === 'number' && body.monthly_price >= 0 ? body.monthly_price : null;
    const yearlyPrice =
      typeof body.yearly_price === 'number' && body.yearly_price >= 0 ? body.yearly_price : null;
    const priceRows = [];
    if (monthlyPrice !== null) {
      priceRows.push({ plan_id: data.id, billing_interval: 'monthly', amount: monthlyPrice, currency: 'USD' });
    }
    if (yearlyPrice !== null) {
      priceRows.push({ plan_id: data.id, billing_interval: 'yearly', amount: yearlyPrice, currency: 'USD' });
    }
    if (priceRows.length > 0) {
      await supabase.from('plan_prices').insert(priceRows);
    }

    const limitRows = sanitizeLimits(body.limits).map((l) => ({ ...l, plan_id: data.id }));
    if (limitRows.length > 0) {
      await supabase.from('plan_limits').upsert(limitRows, { onConflict: 'plan_id,resource_key' });
    }

    const featureRows = sanitizeFeatures(body.features).map((f) => ({ ...f, plan_id: data.id }));
    if (featureRows.length > 0) {
      await supabase.from('plan_features').upsert(featureRows, { onConflict: 'plan_id,feature_key' });
    }

    const { data: fullPlan } = await supabase
      .from('plans')
      .select('*, plan_prices(*), plan_features(*), plan_limits(*)')
      .eq('id', data.id)
      .single();

    return NextResponse.json(fullPlan ?? data, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Failed to create plan' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    assertAdminOrigin(request);
    assertAdminJsonRequest(request);
    const { supabase, internalUserId } = await requireSuperAdmin();

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body.id !== 'string' || !uuidSchema.safeParse(body.id).success) {
      return badRequest('Valid plan id is required');
    }

    const updates: Record<string, unknown> = { updated_by: internalUserId };
    if (typeof body.name === 'string' && body.name.trim()) updates.name = body.name.trim().slice(0, 80);
    if (typeof body.slug === 'string' && /^[a-z0-9_-]{2,60}$/i.test(body.slug.trim())) {
      updates.slug = body.slug.trim().toLowerCase();
    }
    if (typeof body.description === 'string') updates.description = body.description.slice(0, 500);
    if (typeof body.description_ar === 'string') updates.description_ar = body.description_ar.slice(0, 500);
    if (typeof body.status === 'string') {
      if (body.status === 'hidden' || body.status === 'inactive') updates.status = 'hidden';
      else if (body.status === 'archived') updates.status = 'archived';
      else if (body.status === 'active') updates.status = 'active';
    }
    if (typeof body.trial_days === 'number' && body.trial_days >= 0 && body.trial_days <= 365) {
      updates.trial_days = Math.floor(body.trial_days);
    }
    if (typeof body.is_popular === 'boolean') updates.is_popular = body.is_popular;
    if (typeof body.sort_order === 'number') updates.sort_order = Math.floor(body.sort_order);

    const { data, error } = await supabase
      .from('plans')
      .update(updates)
      .eq('id', body.id)
      .select()
      .single();

    if (error || !data) return badRequest('Could not update plan');

    for (const [interval, key] of [
      ['monthly', 'monthly_price'],
      ['yearly', 'yearly_price'],
    ] as const) {
      const amount = body[key];
      if (typeof amount === 'number' && amount >= 0) {
        await supabase
          .from('plan_prices')
          .upsert(
            { plan_id: body.id, billing_interval: interval, amount, currency: 'USD' },
            { onConflict: 'plan_id,billing_interval' },
          );
      }
    }

    const limitRows = sanitizeLimits(body.limits).map((l) => ({ ...l, plan_id: body.id }));
    if (limitRows.length > 0) {
      await supabase.from('plan_limits').upsert(limitRows, { onConflict: 'plan_id,resource_key' });
    }

    const featureRows = sanitizeFeatures(body.features).map((f) => ({ ...f, plan_id: body.id }));
    if (featureRows.length > 0) {
      await supabase.from('plan_features').upsert(featureRows, { onConflict: 'plan_id,feature_key' });
    }

    const { data: fullPlan } = await supabase
      .from('plans')
      .select('*, plan_prices(*), plan_features(*), plan_limits(*)')
      .eq('id', body.id)
      .single();

    return NextResponse.json(fullPlan ?? data);
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Failed to update plan' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    assertAdminOrigin(request);
    const { supabase, internalUserId } = await requireSuperAdmin();

    const url = new URL(request.url);
    let planId = url.searchParams.get('id');
    if (!planId) {
      const body = (await request.json().catch(() => null)) as { id?: string } | null;
      planId = body?.id ?? null;
    }

    if (!planId || !uuidSchema.safeParse(planId).success) {
      return badRequest('Valid plan id is required');
    }

    const { count: activeSubscriptions } = await supabase
      .from('clinic_subscriptions')
      .select('id', { count: 'exact', head: true })
      .eq('plan_id', planId)
      .in('status', ['trialing', 'active', 'past_due', 'grace']);

    if ((activeSubscriptions ?? 0) > 0) {
      // Archive instead of destroying active subscription references
      const { data: archived, error: archiveError } = await supabase
        .from('plans')
        .update({ status: 'archived', updated_by: internalUserId })
        .eq('id', planId)
        .select('id, status')
        .single();

      if (archiveError || !archived) return badRequest('Unable to archive active plan');
      return NextResponse.json({
        archived: true,
        deleted: false,
        message: 'Plan has active clinics and was archived so existing subscriptions remain intact.',
      });
    }

    // Clear historical selected_plan_id references and delete unused plan
    await supabase.from('users').update({ selected_plan_id: null }).eq('selected_plan_id', planId);

    const { error } = await supabase.from('plans').delete().eq('id', planId);
    if (error) return badRequest('Could not delete plan');

    return NextResponse.json({ deleted: true, archived: false, id: planId });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Failed to delete plan' }, { status: 500 });
  }
}
