export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireClinicAccess } from '@/lib/api/utils';
import { internalError } from '@/lib/api/errors';
import { can } from '@/lib/permissions/roles';
import { ensureSubscription } from '@/lib/billing/subscriptions';
import { getBillingUrls, getActivePaymentProvider, getPaymentProviderConfig } from '@/lib/billing/config';
import { createInvoice, markInvoicePaid, buildPlanItems } from '@/lib/billing/invoices';
import { logBillingEvent } from '@/lib/billing/observability';
import { BILLING_EVENT_TYPES } from '@cos/shared';
import { createPaymentProvider, isPaymentProviderConfigured } from '@cos/payments';
import type { BillingInterval } from '@cos/shared';

/**
 * Opens the payment flow for the current subscription:
 * - Online providers: creates a hosted checkout session and returns its URL.
 * - Manual ('none') provider: issues the invoice and marks it paid via credit
 *   (manual billing is an admin-approved path, still fully audited).
 */
export async function POST(request: NextRequest) {
  try {
    const { clinicId, role } = await requireClinicAccess();
    if (!can(role).manage('subscription')) {
      return NextResponse.json({ code: 'FORBIDDEN', message: 'Only clinic owners can access billing' }, { status: 403 });
    }

    const subscription = await ensureSubscription(clinicId);
    if (!subscription) {
      return NextResponse.json({ code: 'NOT_FOUND', message: 'No subscription available' }, { status: 404 });
    }

    const body = (await request.json().catch(() => ({}))) as { billing_interval?: BillingInterval };
    const interval: BillingInterval = body.billing_interval === 'yearly' ? 'yearly' : subscription.billing_interval ?? 'monthly';

    const plan = subscription.plan;
    const price = interval === 'yearly' ? (plan?.price_yearly ?? (plan?.price_monthly ?? 0) * 12) : plan?.price_monthly ?? 0;

    const invoice = await createInvoice({
      clinic_id: clinicId,
      subscription_id: subscription.id,
      plan_id: subscription.plan_id,
      interval,
      items: buildPlanItems(
        { name: plan?.name ?? 'COS Plan' },
        interval,
        new Date(subscription.current_period_start),
        new Date(subscription.current_period_end),
        price,
      ),
      dueInDays: 3,
    });

    const provider = getActivePaymentProvider();
    if (!isPaymentProviderConfigured(provider, getPaymentProviderConfig(provider))) {
      // Manual billing: mark paid via credit, subscription stays active.
      await markInvoicePaid(invoice.id, { paid_via: 'credit', payment_method: 'manual' });
      await logBillingEvent({
        clinic_id: clinicId,
        subscription_id: subscription.id,
        event_type: BILLING_EVENT_TYPES.INVOICE_PAID,
        provider: 'none',
        payload: { invoice_id: invoice.id, method: 'manual' },
      });
      return NextResponse.json({ success: true, manual: true, checkout_url: null, invoice_id: invoice.id });
    }

    const { successUrl, cancelUrl } = getBillingUrls();
    const providerInstance = createPaymentProvider(provider, getPaymentProviderConfig(provider));
    const result = await providerInstance.createCheckout({
      amount: price,
      currency: 'USD',
      description: `${plan?.name ?? 'COS Plan'} subscription (${interval})`,
      clinicId,
      metadata: {
        clinic_id: clinicId,
        subscription_id: subscription.id,
        invoice_id: invoice.id,
        plan_id: subscription.plan_id,
        billing_interval: interval,
      },
      successUrl,
      cancelUrl,
      customerEmail: undefined,
      subscription: { interval: interval === 'yearly' ? 'year' : 'month', planCode: plan?.code ?? 'starter', planName: plan?.name ?? 'COS Plan' },
    });

    if (!result.success) {
      await logBillingEvent({
        clinic_id: clinicId,
        subscription_id: subscription.id,
        event_type: BILLING_EVENT_TYPES.WEBHOOK_IGNORED,
        provider,
        status: 'failed',
        error_message: result.error ?? 'Checkout could not be created',
        payload: { invoice_id: invoice.id },
      });
      return NextResponse.json({ code: 'CHECKOUT_ERROR', message: result.error ?? 'Checkout could not be created' }, { status: 400 });
    }

    await logBillingEvent({
      clinic_id: clinicId,
      subscription_id: subscription.id,
      event_type: 'checkout.created',
      provider,
      provider_event_id: result.providerSessionId,
      payload: { invoice_id: invoice.id, amount: price },
    });

    return NextResponse.json({ success: true, checkout_url: result.checkoutUrl, invoice_id: invoice.id });
  } catch (error) {
    if (error instanceof NextResponse) return error;
    console.error('Billing portal failed:', error);
    return internalError();
  }
}
