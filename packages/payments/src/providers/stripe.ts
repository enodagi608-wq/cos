import { BasePaymentProvider } from './interface';
import type {
  CheckoutInput,
  CheckoutResult,
  CustomerInput,
  ProviderCustomerResult,
  ProviderSubscriptionResult,
  RefundInput,
  RefundResult,
  WebhookVerificationInput,
  WebhookVerifyResult,
} from '../types';
import { hmacHex, readHeader, timingSafeEqualHex } from '../crypto';

const STRIPE_API = 'https://api.stripe.com/v1';

function toMinorUnits(amount: number): number {
  return Math.round(amount * 100);
}

function parseSignatureHeader(header: string): { timestamp: string; signature: string } | null {
  const parts = new Map<string, string>();
  for (const part of header.split(',')) {
    const [key, ...rest] = part.trim().split('=');
    if (key && rest.length > 0) parts.set(key, rest.join('='));
  }
  const signature = parts.get('v1');
  const timestamp = parts.get('t');
  if (!signature || !timestamp) return null;
  return { timestamp, signature };
}

export class StripePaymentProvider extends BasePaymentProvider {
  readonly provider = 'stripe' as const;

  private get apiKey(): string | undefined {
    return this.config.apiKey;
  }

  private get webhookSecret(): string | undefined {
    return this.config.webhookSecret;
  }

  isConfigured(): boolean {
    return Boolean(this.apiKey);
  }

  private async request<T>(path: string, body?: Record<string, unknown>): Promise<T> {
    const apiKey = this.apiKey;
    if (!apiKey) this.notConfigured();

    const form = new URLSearchParams();
    if (body) {
      for (const [key, value] of Object.entries(body)) {
        if (value === undefined || value === null) continue;
        if (typeof value === 'object') {
          form.append(key, JSON.stringify(value));
        } else {
          form.append(key, String(value));
        }
      }
    }

    const response = await fetch(`${STRIPE_API}${path}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
    });

    const text = await response.text().catch(() => '');
    if (!response.ok) {
      throw new Error(`Stripe API error ${response.status}: ${text.slice(0, 300)}`);
    }
    return JSON.parse(text) as T;
  }

  async createCustomer(input: CustomerInput): Promise<ProviderCustomerResult> {
    try {
      const data = await this.request<{ id: string }>('/customers', {
        email: input.email,
        name: input.name,
        metadata: input.metadata,
      });
      return { success: true, provider: this.provider, providerCustomerId: data.id };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { success: false, provider: this.provider, error: message };
    }
  }

  async createCheckout(input: CheckoutInput): Promise<CheckoutResult> {
    try {
      const mode = input.subscription ? 'subscription' : 'payment';
      const body: Record<string, unknown> = {
        mode,
        success_url: input.successUrl,
        cancel_url: input.cancelUrl,
        client_reference_id: input.clinicId,
        metadata: input.metadata,
        'line_items[0][quantity]': 1,
        'line_items[0][price_data][currency]': input.currency.toLowerCase(),
        'line_items[0][price_data][product_data][name]': input.description,
        'line_items[0][price_data][unit_amount]': toMinorUnits(input.amount),
      };
      if (input.subscription) {
        body['line_items[0][price_data][recurring][interval]'] = input.subscription.interval;
        body['metadata[plan_code]'] = input.subscription.planCode;
      }
      if (input.customerEmail) body['customer_email'] = input.customerEmail;

      const data = await this.request<{ id: string; url: string | null }>('/checkout/sessions', body);
      return {
        success: true,
        provider: this.provider,
        checkoutUrl: data.url,
        providerSessionId: data.id,
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { success: false, provider: this.provider, checkoutUrl: null, error: message };
    }
  }

  async getSubscription(providerSubscriptionId: string): Promise<ProviderSubscriptionResult> {
    try {
      const data = await this.request<{ id: string; status: string }>(
        `/subscriptions/${providerSubscriptionId}`,
      );
      return {
        success: true,
        provider: this.provider,
        providerSubscriptionId: data.id,
        status: data.status,
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { success: false, provider: this.provider, error: message };
    }
  }

  async updateSubscription(
    providerSubscriptionId: string,
    params: Record<string, unknown>,
  ): Promise<ProviderSubscriptionResult> {
    try {
      const data = await this.request<{ id: string; status: string }>(
        `/subscriptions/${providerSubscriptionId}`,
        params,
      );
      return {
        success: true,
        provider: this.provider,
        providerSubscriptionId: data.id,
        status: data.status,
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { success: false, provider: this.provider, error: message };
    }
  }

  async cancelSubscription(
    providerSubscriptionId: string,
    atPeriodEnd: boolean,
  ): Promise<ProviderSubscriptionResult> {
    return this.updateSubscription(providerSubscriptionId, { cancel_at_period_end: atPeriodEnd });
  }

  async refundPayment(input: RefundInput): Promise<RefundResult> {
    try {
      const data = await this.request<{ id: string }>('/refunds', {
        payment_intent: input.providerPaymentId,
        amount: input.amount !== undefined ? toMinorUnits(input.amount) : undefined,
        reason: input.reason,
      });
      return { success: true, provider: this.provider, refundId: data.id };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { success: false, provider: this.provider, error: message };
    }
  }

  async verifyWebhook(input: WebhookVerificationInput): Promise<WebhookVerifyResult> {
    const secret = input.secret ?? this.webhookSecret;
    const header = readHeader(input.headers, 'stripe-signature');
    if (!secret || !header) {
      return {
        success: false,
        provider: this.provider,
        error: header ? 'Stripe webhook secret is not configured' : 'Missing stripe-signature header',
      };
    }

    const parsed = parseSignatureHeader(header);
    if (!parsed) {
      return { success: false, provider: this.provider, error: 'Malformed stripe-signature header' };
    }

    const signedPayload = `${parsed.timestamp}.${input.rawBody}`;
    const expected = await hmacHex(secret, signedPayload);
    if (!timingSafeEqualHex(parsed.signature, expected)) {
      return { success: false, provider: this.provider, error: 'Stripe signature verification failed' };
    }

    let event: { type?: string; id?: string; data?: unknown };
    try {
      event = JSON.parse(input.rawBody) as { type?: string; id?: string; data?: unknown };
    } catch {
      return { success: false, provider: this.provider, error: 'Invalid webhook JSON payload' };
    }

    return {
      success: true,
      provider: this.provider,
      eventType: event.type,
      providerEventId: event.id,
      data: event.data,
    };
  }
}
