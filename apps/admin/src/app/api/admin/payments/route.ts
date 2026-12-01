import { NextRequest, NextResponse } from 'next/server';
import {
  assertAdminJsonRequest,
  assertAdminOrigin,
  requireAdmin,
  requireSuperAdmin,
} from '@/lib/admin/auth';
import { manualPaymentCreateSchema, paymentPatchSchema } from '@/lib/admin/validators';
import { badRequest, fromZodError } from '@/lib/admin/errors';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const { supabase } = await requireAdmin();

    const [providersResult, attemptsResult, eventsResult, invoicesResult, clinicsResult] = await Promise.all([
      supabase.from('payment_provider_accounts').select('*').order('provider'),
      supabase
        .from('payment_attempts')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100),
      supabase
        .from('billing_events')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100),
      supabase
        .from('invoices')
        .select('id, invoice_number, clinic_id, amount, currency, status, payment_method, paid_via, paid_at, refunded_at, note, created_at, clinics:clinic_id(id, name)')
        .is('deleted_at', null)
        .order('created_at', { ascending: false })
        .limit(100),
      supabase
        .from('clinics')
        .select('id, name')
        .is('deleted_at', null)
        .order('name', { ascending: true })
        .limit(200),
    ]);

    if (providersResult.error || attemptsResult.error || eventsResult.error) {
      return badRequest('Unable to load payment records');
    }

    return NextResponse.json({
      providers: providersResult.data ?? [],
      attempts: attemptsResult.data ?? [],
      events: eventsResult.data ?? [],
      invoices: invoicesResult.data ?? [],
      clinics: clinicsResult.data ?? [],
    });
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

    const parsed = manualPaymentCreateSchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    const { clinicId, amount, currency, paymentMethod, note, activateSubscription } = parsed.data;
    const now = new Date();
    const nowIso = now.toISOString();

    const { data: sub } = await supabase
      .from('subscriptions')
      .select('id, plan_id, billing_interval')
      .eq('clinic_id', clinicId)
      .maybeSingle();

    const invoiceNumber = `MAN-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`;

    const { data: invoice, error: invoiceErr } = await supabase
      .from('invoices')
      .insert({
        clinic_id: clinicId,
        subscription_id: sub?.id ?? null,
        plan_id: sub?.plan_id ?? null,
        billing_interval: sub?.billing_interval ?? null,
        invoice_number: invoiceNumber,
        amount,
        subtotal: amount,
        currency: currency.toUpperCase(),
        status: 'paid',
        paid_at: nowIso,
        payment_method: paymentMethod,
        paid_via: 'manual',
        note: note?.trim() || 'Recorded by platform administrator',
      })
      .select()
      .single();

    if (invoiceErr || !invoice) {
      return badRequest('Could not record invoice');
    }

    await supabase.from('payment_attempts').insert({
      invoice_id: invoice.id,
      clinic_id: clinicId,
      provider: 'none',
      amount,
      status: 'succeeded',
      provider_payment_id: invoiceNumber,
      metadata: { payment_method: paymentMethod, recorded_by: internalUserId },
    });

    if (activateSubscription && sub) {
      const nextPeriodEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
      await supabase
        .from('subscriptions')
        .update({
          status: 'active',
          last_payment_at: nowIso,
          current_period_end: nextPeriodEnd,
          updated_at: nowIso,
        })
        .eq('id', sub.id);
    }

    await supabase.from('billing_events').insert({
      clinic_id: clinicId,
      subscription_id: sub?.id ?? null,
      event_type: 'manual_payment_recorded',
      message: `Manual payment ${amount} ${currency.toUpperCase()} (${paymentMethod}) recorded`,
      provider: 'none',
      status: 'success',
      created_by: internalUserId,
    });

    return NextResponse.json(invoice, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    assertAdminOrigin(request);
    assertAdminJsonRequest(request);
    const { supabase, internalUserId } = await requireSuperAdmin();

    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');

    const parsed = paymentPatchSchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    const nowIso = new Date().toISOString();

    if (parsed.data.type === 'provider_toggle') {
      const updates: Record<string, unknown> = { updated_at: nowIso };
      if (parsed.data.is_active !== undefined) updates.is_active = parsed.data.is_active;
      if (parsed.data.test_mode !== undefined) updates.test_mode = parsed.data.test_mode;

      const { data, error } = await supabase
        .from('payment_provider_accounts')
        .update(updates)
        .eq('id', parsed.data.providerId)
        .select()
        .single();

      if (error) return badRequest('Could not update payment provider');
      return NextResponse.json(data);
    }

    const { invoiceId, status } = parsed.data;
    const { data: existing, error: fetchErr } = await supabase
      .from('invoices')
      .select('id, clinic_id, subscription_id, amount, currency')
      .eq('id', invoiceId)
      .single();

    if (fetchErr || !existing) return badRequest('Invoice not found');

    const updates: Record<string, unknown> = { status };
    if (status === 'paid') updates.paid_at = nowIso;
    if (status === 'refunded') {
      updates.refunded_at = nowIso;
      updates.refund_amount = existing.amount;
    }

    const { data: updated, error: updateErr } = await supabase
      .from('invoices')
      .update(updates)
      .eq('id', invoiceId)
      .select()
      .single();

    if (updateErr) return badRequest('Could not update invoice');

    await supabase.from('billing_events').insert({
      clinic_id: existing.clinic_id,
      subscription_id: existing.subscription_id,
      event_type: `invoice_${status}`,
      message: `Invoice ${invoiceId.slice(0, 8)} marked ${status} by platform admin`,
      provider: 'none',
      status: status === 'paid' ? 'success' : 'warning',
      created_by: internalUserId,
    });

    return NextResponse.json(updated);
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
