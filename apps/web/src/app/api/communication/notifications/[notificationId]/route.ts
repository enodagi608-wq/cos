export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { badRequest, notFound } from '@/lib/api/errors';
import { dispatchAndRecord } from '@/lib/communication/engine';
import type { Channel } from '@cos/communication';

function unwrapRelation<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ notificationId: string }> },
) {
  try {
    const { supabase, clinicId } = await requireClinicAccess();
    const { notificationId } = await params;

    const body = await request.json().catch(() => ({}));
    const isRead = typeof body?.is_read === 'boolean' ? body.is_read : true;

    const { data, error } = await supabase
      .from('notifications')
      .update({
        is_read: isRead,
        read_at: isRead ? new Date().toISOString() : null,
      })
      .eq('id', notificationId)
      .eq('clinic_id', clinicId)
      .select()
      .maybeSingle();

    if (error) return badRequest(error.message);
    if (!data) return notFound('Notification not found');

    return NextResponse.json(data);
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ notificationId: string }> },
) {
  try {
    const { supabase, clinicId } = await requireClinicAccess();
    const { notificationId } = await params;

    const { data: notification } = await supabase
      .from('notifications')
      .select(`
        *,
        appointments:appointment_id (
          id,
          patients:patient_id (id, name, phone, email)
        )
      `)
      .eq('id', notificationId)
      .eq('clinic_id', clinicId)
      .maybeSingle();

    if (!notification) return notFound('Notification not found');

    const appt = unwrapRelation(
      notification.appointments as
        | { id: string; patients: { id: string; name: string; phone: string | null; email: string | null } | null }
        | Array<{ id: string; patients: { id: string; name: string; phone: string | null; email: string | null } | null }>
        | null,
    );
    const patient = unwrapRelation(appt?.patients);
    const channel = notification.channel as Channel;
    const destination = channel === 'email' ? patient?.email : patient?.phone;

    if (!destination) {
      return badRequest(`No recipient ${channel === 'email' ? 'email' : 'phone'} associated with this notification`);
    }

    const result = await dispatchAndRecord(
      { supabase, clinicId, notificationId: notification.id, channel },
      destination,
      notification.title,
      notification.body,
    );

    const { data: updated } = await supabase
      .from('notifications')
      .select('*')
      .eq('id', notification.id)
      .maybeSingle();

    return NextResponse.json({ ...(updated ?? notification), send_result: result }, { status: result.success ? 200 : 422 });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
