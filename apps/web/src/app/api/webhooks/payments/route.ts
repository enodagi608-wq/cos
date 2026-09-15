import { NextRequest, NextResponse } from 'next/server';
import { verifyWebhookSignature } from '@cos/payments';
import { getServiceClient } from '@/lib/supabase/service';
import { rateLimitOrThrow } from '@/lib/api/rate-limit';
import { logBillingEvent } from '@/lib/billing/observability';
import { BILLING_EVENT_TYPES } from '@cos/shared';
import { markInvoicePaid, markInvoiceFailed, refundInvoice } from '@/lib/billing/invoices';
import { transitionSubscription } from '@/lib/billing/subscriptions';
import { getPaymentProviderConfig } from '@/lib/billing/config';
import type { PaymentProvider, WebhookVerifyResult } from '@cos/payments';

/**
 * Payment webhook endpoint.
 * Security: every request is signature-verified per provider; raw body is used
 * for HMAC so nothing is re-serialized. All events are recorded to
 * billing_events (immutable audit). Unknown or unverified events are ignored.
 */
export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  rateLimitOrThrow(request, 'payment-webhook', 100, 60_000);
  const provider = (request.nextUrl.searchParams.get('provider') ?? 'stripe') as PaymentProvider;
  const rawBody = await request.text();

  const headers: Record<string, string | string[] | undefined> = {};
  for (const [key, value] of request.headers.entries()) {
    headers[key] = value;
  }

  const config = getPaymentProviderConfig(provider);
  const verification = await verifyWebhookSignature({
    provider,
    rawBody,
    headers,
    secret: config.webhookSecret ?? config.hmacSecret ?? undefined,
  });

  if (!verification.success) {
    await logBillingEvent({
      event_type: BILLING_EVENT_TYPES.WEBHOOK_VERIFY_FAILED,
      provider,
      status: 'failed',
      error_message: verification.error ?? 'Signature verification failed',
      payload: { provider_event_id: verification.providerEventId ?? null },
    });
    return NextResponse.json({ error: 'Verification failed' }, { status: 400 });
  }

  return handleVerifiedWebhook(provider, verification);
}

async function handleVerifiedWebhook(
  provider: PaymentProvider,
  verification: WebhookVerifyResult,
): Promise<NextResponse> {
  const eventType = verification.eventType ?? 'unknown';

  await logBillingEvent({
    event_type: BILLING_EVENT_TYPES.WEBHOOK_RECEIVED,
    provider,
    provider_event_id: verification.providerEventId ?? null,
    payload: { event_type: eventType },
    status: 'received',
  });

  try {
    const data = (verification.data ?? {}) as Record<string, unknown>;
    const object = (data as { object?: Record<string, unknown> }).object ?? (data as Record<string, unknown>);
    const metadata = (object.metadata ?? {}) as Record<string, string>;

    const invoiceId = await findInvoiceId(object, metadata);
    const clinicId = metadata.clinic_id ?? String(object.client_reference_id ?? '');
    const subscriptionId = metadata.subscription_id ?? null;

    const isPaymentSuccess = isSuccessEvent(provider, eventType, object);
    const isPaymentFailure = isFailureEvent(provider, eventType, object);
    const isRefundEvent = eventType.includes('refund') || eventType.includes('charge.refunded');
    const isCancellation = eventType.includes('subscription.deleted') || eventType.includes('cancelled');
    const isPastDue = eventType.includes('past_due') || eventType.includes('payment_failed') || eventType.includes('failed');

    if (invoiceId) {
      if (isPaymentSuccess) {
        await markInvoicePaid(invoiceId, {
          paid_via: 'provider',
          payment_method: provider,
          provider_payment_id: String(object.id ?? ''),
          provider_invoice_id: String(object.invoice ?? verification.providerEventId ?? ''),
        });
        await logBillingEvent({
          clinic_id: clinicId || null,
          subscription_id: subscriptionId,
          event_type: BILLING_EVENT_TYPES.INVOICE_PAID,
          provider,
          provider_event_id: verification.providerEventId ?? null,
          payload: { invoice_id: invoiceId, object_id: String(object.id ?? '') },
        });
      } else if (isRefundEvent) {
        await refundInvoice(invoiceId, {
          amount: typeof object.amount === 'number' ? object.amount / 100 : undefined,
          reason: 'Provider refund',
        });
        await logBillingEvent({
          clinic_id: clinicId || null,
          subscription_id: subscriptionId,
          event_type: BILLING_EVENT_TYPES.PAYMENT_REFUNDED,
          provider,
          provider_event_id: verification.providerEventId ?? null,
          payload: { invoice_id: invoiceId },
        });
      } else if (isPaymentFailure) {
        await markInvoiceFailed(invoiceId);
        await logBillingEvent({
          clinic_id: clinicId || null,
          subscription_id: subscriptionId,
          event_type: BILLING_EVENT_TYPES.INVOICE_FAILED,
          provider,
          provider_event_id: verification.providerEventId ?? null,
          payload: { invoice_id: invoiceId },
        });
      }
    }

    if (isCancellation && clinicId) {
      await transitionSubscription(clinicId, 'cancelled', { reason: 'provider_cancelled' });
    } else if (isPastDue && clinicId && !invoiceId) {
      await transitionSubscription(clinicId, 'past_due', { reason: 'provider_past_due' });
    }

    await logBillingEvent({
      clinic_id: clinicId || null,
      subscription_id: subscriptionId,
      event_type: BILLING_EVENT_TYPES.WEBHOOK_RECEIVED,
      provider,
      provider_event_id: verification.providerEventId ?? null,
      payload: { event_type: eventType, handled: true },
      status: 'processed',
    });

    return NextResponse.json({ received: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    await logBillingEvent({
      event_type: BILLING_EVENT_TYPES.WEBHOOK_IGNORED,
      provider,
      provider_event_id: verification.providerEventId ?? null,
      payload: { event_type: eventType },
      status: 'failed',
      error_message: message,
    });
    console.error('Webhook processing failed:', error);
    return NextResponse.json({ error: 'Processing failed' }, { status: 500 });
  }
}

async function findInvoiceId(
  object: Record<string, unknown>,
  metadata: Record<string, string>,
): Promise<string | null> {
  if (metadata.invoice_id) return metadata.invoice_id;

  const candidateIds = [
    String(object.id ?? ''),
    String(object.invoice ?? ''),
    String(object.payment_intent ?? ''),
    String(object.payment_id ?? ''),
    String(object.transaction_id ?? ''),
    String(object.PaymentId ?? ''),
    String(object.order_id ?? ''),
  ].filter(Boolean);

  const service = getServiceClient();
  for (const candidate of candidateIds) {
    const { data } = await service
      .from('invoices')
      .select('id')
      .or(`provider_payment_id.eq.${candidate},provider_invoice_id.eq.${candidate}`)
      .is('deleted_at', null)
      .maybeSingle();
    if (data?.id) return data.id;
  }
  return null;
}

function isSuccessEvent(provider: PaymentProvider, eventType: string, object: Record<string, unknown>): boolean {
  const success = object.success ?? object.paid ?? object.IsSuccess;
  switch (provider) {
    case 'stripe':
      return eventType === 'checkout.session.completed' || eventType === 'invoice.paid';
    case 'myfatoorah':
      return eventType === 'transaction.status' && (success === true || String(object.Status ?? '').toLowerCase().includes('success'));
    case 'paymob':
      return eventType === 'TRANSACTION' && success === true;
    case 'tap':
      return eventType.includes('charge.completed') || (eventType === 'charge.updated' && success === true);
    default:
      return false;
  }
}

function isFailureEvent(provider: PaymentProvider, eventType: string, object: Record<string, unknown>): boolean {
  const success = object.success ?? object.paid;
  switch (provider) {
    case 'stripe':
      return eventType === 'invoice.payment_failed' || eventType === 'charge.failed';
    case 'myfatoorah':
      return eventType === 'transaction.status' && (success === false || String(object.Status ?? '').toLowerCase().includes('fail'));
    case 'paymob':
      return eventType === 'TRANSACTION' && success === false;
    case 'tap':
      return eventType.includes('charge.failed') || eventType.includes('charge.cancelled');
    default:
      return false;
  }
}

export const config = {
  runtime: 'nodejs',
};
