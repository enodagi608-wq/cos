export const runtime = 'nodejs';

import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getServiceClient } from '@/lib/supabase/service';

export async function GET() {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { code: 'UNAUTHORIZED', message: 'Not authenticated' },
        { status: 401 },
      );
    }

    const admin = getServiceClient();

    const { data: userRow } = await admin
      .from('users')
      .select('id, registration_status')
      .eq('auth_uid', user.id)
      .maybeSingle();

    let platformRole: string | null = null;
    let clinicRole: string | null = null;
    let hasClinic = false;

    if (userRow?.id) {
      const [{ data: staffRow }, { data: clinicRows }] = await Promise.all([
        admin
          .from('platform_staff')
          .select('role, status')
          .eq('user_id', userRow.id)
          .eq('status', 'active')
          .maybeSingle(),
        admin
          .from('clinic_users')
          .select('role, clinic_id, is_owner')
          .eq('user_id', userRow.id)
          .eq('status', 'active')
          .order('is_owner', { ascending: false })
          .limit(5),
      ]);

      platformRole = staffRow?.role ?? null;
      if (clinicRows && clinicRows.length > 0) {
        hasClinic = true;
        clinicRole = (clinicRows[0]?.role as string | undefined) ?? 'owner';
      }
    }

    const isPlatformAdmin = platformRole === 'super_admin' || platformRole === 'support';
    const adminUrl = process.env.NEXT_PUBLIC_ADMIN_URL?.trim() || null;

    let isPatient = false;
    if (!hasClinic && !isPlatformAdmin) {
      const { data: patientRow } = await admin
        .from('patients')
        .select('id')
        .eq('auth_uid', user.id)
        .is('deleted_at', null)
        .limit(1)
        .maybeSingle();
      isPatient = Boolean(patientRow);
    }

    let roleType: 'platform_admin' | 'staff' | 'patient' = 'staff';
    let redirectPath = '/dashboard';

    if (userRow?.registration_status === 'plan_pending' || userRow?.registration_status === 'email_unverified') {
      roleType = 'staff';
      redirectPath = '/select-plan';
    } else if (hasClinic && clinicRole) {
      roleType = 'staff';
      if (clinicRole === 'doctor' || clinicRole === 'nurse') {
        redirectPath = '/doctor';
      } else if (clinicRole === 'receptionist') {
        redirectPath = '/reception';
      } else {
        redirectPath = '/dashboard';
      }
    } else if (isPlatformAdmin) {
      roleType = 'platform_admin';
      redirectPath = '/dashboard';
    } else if (isPatient || user.user_metadata?.role === 'patient') {
      roleType = 'patient';
      redirectPath = '/patient/dashboard';
    }

    return NextResponse.json({
      roleType,
      clinicRole,
      platformRole,
      isPlatformAdmin,
      hasClinic,
      redirectPath,
      adminUrl: isPlatformAdmin ? adminUrl : null,
    });
  } catch (err) {
    console.error('[session-role] Failed to resolve user role:', err);
    return NextResponse.json(
      {
        roleType: 'staff',
        clinicRole: null,
        platformRole: null,
        isPlatformAdmin: false,
        hasClinic: false,
        redirectPath: '/dashboard',
        adminUrl: null,
      },
      { status: 200 },
    );
  }
}
