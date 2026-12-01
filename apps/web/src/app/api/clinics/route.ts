import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/api/utils';
import { getServiceClient } from '@/lib/supabase/service';
import { assertSameOrigin } from '@/lib/api/security';
import { badRequest, internalError } from '@/lib/api/errors';
import { rateLimitOrThrow } from '@/lib/api/rate-limit';
import { findLebanonArea, isLebanonCountry } from '@/lib/lebanon/areas';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const { supabase, user } = await requireAuth();
    const { data: internalUser } = await supabase
      .from('users')
      .select('id')
      .eq('auth_uid', user.id)
      .maybeSingle();

    if (!internalUser) {
      return NextResponse.json({ data: [] });
    }

    const { data, error } = await supabase
      .from('clinic_users')
      .select('clinic_id, role, is_owner, clinics:clinic_id(id, name, slug)')
      .eq('user_id', internalUser.id)
      .eq('status', 'active');

    if (error) return badRequest('Unable to load clinics');

    const clinics = (data ?? []).map((row: Record<string, unknown>) => {
      const clinicObj = Array.isArray(row.clinics) ? row.clinics[0] : row.clinics;
      const c = (clinicObj as { id?: string; name?: string; slug?: string } | null) ?? null;
      return {
        clinic_id: row.clinic_id as string,
        role: row.role as string,
        is_owner: Boolean(row.is_owner),
        name: c?.name ?? 'Clinic',
        slug: c?.slug ?? null,
      };
    });

    return NextResponse.json({ data: clinics });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    rateLimitOrThrow(request, 'clinic-create', 5, 60_000);

    const { supabase, user } = await requireAuth();

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body.name !== 'string' || !body.name.trim()) {
      return badRequest('Clinic name is required');
    }

    if (typeof body.country === 'string' && !isLebanonCountry(body.country)) {
      return badRequest('COS currently operates exclusively in Lebanon');
    }

    const areaInput = typeof body.area === 'string' ? body.area.trim() : null;
    const cityInput = typeof body.city === 'string' ? body.city.trim() : null;
    const governorateInput = typeof body.governorate === 'string' ? body.governorate.trim() : null;
    const matchedArea = findLebanonArea(areaInput || cityInput);

    const { data: clinicId, error } = await supabase.rpc('create_clinic_for_current_user', {
      p_name: body.name.trim().slice(0, 200),
      p_address: typeof body.address === 'string' && body.address.trim() ? body.address.trim().slice(0, 500) : null,
      p_phone: typeof body.phone === 'string' && body.phone.trim() ? body.phone.trim().slice(0, 50) : null,
      p_city: cityInput ? cityInput.slice(0, 100) : (matchedArea?.nameEn ?? null),
      p_area: areaInput ? areaInput.slice(0, 100) : (matchedArea?.nameEn ?? null),
      p_governorate: governorateInput ? governorateInput.slice(0, 100) : (matchedArea?.governorateId ?? null),
    });

    if (error || !clinicId) {
      return badRequest('Unable to create clinic');
    }

    if (matchedArea) {
      await supabase
        .from('clinics')
        .update({ map_lat: matchedArea.lat, map_lng: matchedArea.lng })
        .eq('id', clinicId);
    }

    // Bind the user's selected_plan_id (or active starter tier) to clinic_subscriptions
    try {
      const service = getServiceClient();
      const { data: userRow } = await service
        .from('users')
        .select('id, selected_plan_id')
        .eq('auth_uid', user.id)
        .maybeSingle();

      let plan: Record<string, any> | null = null;
      if (userRow?.selected_plan_id) {
        const { data: chosen } = await service
          .from('plans')
          .select('*')
          .eq('id', userRow.selected_plan_id)
          .maybeSingle();
        plan = chosen;
      }
      if (!plan) {
        const { data: fallback } = await service
          .from('plans')
          .select('*')
          .eq('status', 'active')
          .order('sort_order', { ascending: true })
          .limit(1)
          .maybeSingle();
        plan = fallback;
      }

      if (plan) {
        const now = new Date();
        const trialEnd = new Date(now);
        trialEnd.setUTCDate(trialEnd.getUTCDate() + (plan.trial_days || 14));
        const periodEnd = new Date(now);
        periodEnd.setUTCMonth(periodEnd.getUTCMonth() + 1);

        const { data: subscription } = await service
          .from('clinic_subscriptions')
          .upsert(
            {
              clinic_id: clinicId,
              plan_id: plan.id,
              status: 'trialing',
              billing_interval: 'monthly',
              trial_start: now.toISOString(),
              trial_end: trialEnd.toISOString(),
              current_period_start: now.toISOString(),
              current_period_end: periodEnd.toISOString(),
              plan_version_snapshot: { plan_id: plan.id, name: plan.name, slug: plan.slug },
            },
            { onConflict: 'clinic_id' },
          )
          .select('id')
          .single();

        if (subscription?.id) {
          await service
            .from('clinics')
            .update({ subscription_id: subscription.id, registration_status: 'onboarding' })
            .eq('id', clinicId);
        }
      }

      if (userRow?.id) {
        await service
          .from('users')
          .update({ registration_status: 'onboarding' })
          .eq('id', userRow.id);
      }
    } catch {
      // Non-fatal fallback if subscription assignment has a transient failure
    }

    return NextResponse.json({ data: { clinic_id: clinicId } }, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
