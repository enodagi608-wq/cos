export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { randomBytes } from 'node:crypto';
import { requireClinicAccess } from '@/lib/api/utils';
import { badRequest, forbidden, internalError } from '@/lib/api/errors';
import { writeAuditLog } from '@/lib/audit';
import { enforceQuota, QuotaExceededError } from '@/lib/billing/enforce';
import { sendViaChannel } from '@cos/communication';
import { providerConfigsFromEnv } from '@/lib/communication/engine';

interface InvitationInput {
  name: string;
  email: string;
  role: 'receptionist' | 'doctor' | 'manager' | 'nurse';
}

export async function GET() {
  try {
    const { supabase, clinicId } = await requireClinicAccess();
    const { data, error } = await supabase
      .from('clinic_invitations')
      .select('*')
      .eq('clinic_id', clinicId)
      .order('created_at', { ascending: false });

    if (error) return badRequest(error.message);
    return NextResponse.json({ data: data ?? [] });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}

export async function POST(request: NextRequest) {
  try {
    const { supabase, clinicId, role, internalUserId } = await requireClinicAccess();
    if (!['owner', 'manager'].includes(role)) {
      return forbidden('Only owner or manager can invite staff members');
    }

    const body = (await request.json().catch(() => null)) as { invitations?: InvitationInput[] } | null;
    if (!body || !Array.isArray(body.invitations)) {
      return badRequest('invitations array is required');
    }

    const valid = body.invitations.filter(
      (i) => typeof i.name === 'string' && i.name.trim() && typeof i.email === 'string' && i.email.includes('@'),
    );
    if (valid.length === 0) {
      return badRequest('At least one valid staff invitation is required');
    }

    try {
      await enforceQuota(clinicId, 'staff_users', valid.length);
      const doctorCount = valid.filter((i) => i.role === 'doctor').length;
      if (doctorCount > 0) {
        await enforceQuota(clinicId, 'doctors', doctorCount);
      }
    } catch (quotaError) {
      if (quotaError instanceof QuotaExceededError) {
        return NextResponse.json(
          {
            code: 'QUOTA_EXCEEDED',
            message: 'Staff limit reached for your plan. Upgrade to invite more team members.',
          },
          { status: 403 },
        );
      }
      throw quotaError;
    }

    const { data: clinic } = await supabase
      .from('clinics')
      .select('name')
      .eq('id', clinicId)
      .maybeSingle();

    const rows = valid.map((inv) => ({
      clinic_id: clinicId,
      name: inv.name.trim(),
      email: inv.email.trim().toLowerCase(),
      role: (['receptionist', 'doctor', 'manager', 'nurse'].includes(inv.role) ? inv.role : 'receptionist') as InvitationInput['role'],
      token: randomBytes(24).toString('hex'),
      status: 'pending',
      invited_by: internalUserId,
    }));

    const { data: inserted, error } = await supabase
      .from('clinic_invitations')
      .insert(rows)
      .select();

    if (error) return badRequest(error.message);

    // Best-effort email invitation dispatch when Resend is configured
    const configs = providerConfigsFromEnv();
    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';
    await Promise.allSettled(
      (inserted ?? []).map((inv: { email: string; name: string; role: string; token: string }) =>
        sendViaChannel(
          'email',
          {
            to: inv.email,
            subject: `You are invited to join ${clinic?.name ?? 'COS Clinic'}`,
            body: `Hello ${inv.name},\n\nYou have been invited to join ${clinic?.name ?? 'COS Clinic'} as ${inv.role}.\nSign up or log in at ${appUrl}/register?invite=${inv.token}\n`,
          },
          configs,
        ),
      ),
    );

    await supabase.from('clinics').update({ setup_completion: 90 }).eq('id', clinicId);

    await writeAuditLog({
      clinic_id: clinicId,
      action: 'CREATE',
      entity_type: 'clinic_invitation',
      entity_id: clinicId,
      new_values: { count: rows.length },
    });

    return NextResponse.json({ data: inserted ?? [] }, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { supabase, clinicId, role } = await requireClinicAccess();
    if (!['owner', 'manager'].includes(role)) {
      return forbidden('Only owner or manager can revoke invitations');
    }
    const id = new URL(request.url).searchParams.get('id');
    if (!id) return badRequest('id query param is required');

    const { error } = await supabase
      .from('clinic_invitations')
      .update({ status: 'revoked' })
      .eq('id', id)
      .eq('clinic_id', clinicId);

    if (error) return badRequest(error.message);
    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return internalError();
  }
}
