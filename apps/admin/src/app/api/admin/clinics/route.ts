import { NextRequest, NextResponse } from 'next/server';
import {
  assertAdminJsonRequest,
  assertAdminOrigin,
  requireAdmin,
  requireSuperAdmin,
  sanitizeAdminSearch,
} from '@/lib/admin/auth';
import { LEBANON_COUNTRY_NAME, LEBANON_TIMEZONE } from '@/lib/admin/lebanon';
import { clinicCreateSchema, clinicUpdateSchema } from '@/lib/admin/validators';
import { badRequest, fromZodError } from '@/lib/admin/errors';

export const runtime = 'nodejs';

function slugifyClinic(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const suffix = Math.random().toString(36).slice(2, 6);
  return base ? `${base}-${suffix}` : `clinic-${suffix}`;
}

export async function GET(request: NextRequest) {
  try {
    const { supabase } = await requireAdmin();

    const url = new URL(request.url);
    const rawSearch = url.searchParams.get('search') ?? '';
    const safeSearch = sanitizeAdminSearch(rawSearch);
    const page = Math.max(1, parseInt(url.searchParams.get('page') ?? '1', 10) || 1);
    const pageSize = Math.min(50, Math.max(10, parseInt(url.searchParams.get('page_size') ?? '20', 10) || 20));

    let query = supabase
      .from('clinics')
      .select(
        `
        *,
        subscriptions (
          id, status, plan_id, billing_interval, current_period_end, trial_ends_at, next_payment_at,
          plans:plan_id (name, code, price_monthly)
        )
      `,
        { count: 'exact' },
      )
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .range((page - 1) * pageSize, page * pageSize - 1);

    if (safeSearch) {
      query = query.or(
        `name.ilike.%${safeSearch}%,slug.ilike.%${safeSearch}%,email.ilike.%${safeSearch}%,area.ilike.%${safeSearch}%,city.ilike.%${safeSearch}%`,
      );
    }

    const { data, count, error } = await query;
    if (error) return badRequest('Unable to load clinics');

    return NextResponse.json({ data: data ?? [], total: count ?? 0, page, page_size: pageSize });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    assertAdminOrigin(request);
    assertAdminJsonRequest(request);
    const { supabase, internalUserId } = await requireSuperAdmin();

    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');

    const parsed = clinicCreateSchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    const input = parsed.data;
    const slug = input.slug?.trim().toLowerCase() || slugifyClinic(input.name);
    const cleanArea = input.area?.trim() || null;
    const cleanCity = input.city?.trim() || cleanArea || 'Beirut';

    const { data: clinic, error: insertError } = await supabase
      .from('clinics')
      .insert({
        name: input.name.trim(),
        slug,
        email: input.email ? input.email.trim() : null,
        phone: input.phone ? input.phone.trim() : null,
        governorate: input.governorate ? input.governorate.trim() : null,
        area: cleanArea,
        city: cleanCity,
        country: LEBANON_COUNTRY_NAME,
        timezone: input.timezone || LEBANON_TIMEZONE,
        status: input.status,
        is_published: input.is_published,
      })
      .select()
      .single();

    if (insertError || !clinic) {
      return badRequest('Could not create clinic');
    }

    if (input.planId) {
      const now = new Date();
      const periodEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
      const trialEnd =
        input.status === 'trial'
          ? new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000).toISOString()
          : null;

      await supabase.from('subscriptions').insert({
        clinic_id: clinic.id,
        plan_id: input.planId,
        status: input.status === 'trial' ? 'trial' : 'active',
        billing_interval: 'monthly',
        current_period_start: now.toISOString(),
        current_period_end: periodEnd,
        trial_ends_at: trialEnd,
      });
    }

    await supabase.from('billing_events').insert({
      clinic_id: clinic.id,
      event_type: 'clinic_created_by_admin',
      message: `Clinic "${clinic.name}" created by platform admin`,
      status: 'info',
      created_by: internalUserId,
    });

    return NextResponse.json(clinic, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    assertAdminOrigin(request);
    assertAdminJsonRequest(request);
    const { supabase } = await requireSuperAdmin();

    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');

    const parsed = clinicUpdateSchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    const { id, ...fields } = parsed.data;
    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (fields.name !== undefined) updates.name = fields.name.trim();
    if (fields.email !== undefined) updates.email = fields.email ? fields.email.trim() : null;
    if (fields.phone !== undefined) updates.phone = fields.phone ? fields.phone.trim() : null;
    if (fields.governorate !== undefined) {
      updates.governorate = fields.governorate ? fields.governorate.trim() : null;
    }
    if (fields.area !== undefined) {
      const areaVal = fields.area ? fields.area.trim() : null;
      updates.area = areaVal;
      if (areaVal && fields.city === undefined) {
        updates.city = areaVal;
      }
    }
    if (fields.city !== undefined) updates.city = fields.city ? fields.city.trim() : null;
    if (fields.country !== undefined) updates.country = LEBANON_COUNTRY_NAME;
    if (fields.address !== undefined) updates.address = fields.address ? fields.address.trim() : null;
    if (fields.timezone !== undefined) updates.timezone = fields.timezone;
    if (fields.status !== undefined) updates.status = fields.status;
    if (fields.is_published !== undefined) updates.is_published = fields.is_published;

    const { data, error } = await supabase
      .from('clinics')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error) return badRequest('Could not update clinic');
    return NextResponse.json(data);
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
