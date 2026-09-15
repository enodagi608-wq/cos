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
import { hmacBase64, readHeader, timingSafeEqualBase64 } from '../crypto';

const TAP_API = 'https://api.tap.company/v2';

export class TapPaymentProvider extends BasePaymentProvider {
  readonly provider = 'tap' as const;

  private get apiKey(): string | undefined {
    return this.config.apiKey;
  }

  private get webhookSecret(): string | undefined {
    return this.config.webhookSecret;
  }

  isConfigured(): boolean {
    return Boolean(this.apiKey);
  }

  private async request<T>(path: string, body: Record<string, unknown>): Promise<T> {
    const apiKey = this.apiKey;
    if (!apiKey) this.notConfigured();

    const response = await fetch(`${TAP_API}${path}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    const text = await response.text().catch(() => '');
    if (!response.ok) {
      throw new Error(`Tap API error ${response.status}: ${text.slice(0, 300)}`);
    }
    return JSON.parse(text) as T;
  }

  async createCustomer(input: CustomerInput): Promise<ProviderCustomerResult> {
    try {
      const data = await this.request<{ id?: string }>('/customers', {
        first_name: input.name,
        email: input.email,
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
      const data = await this.request<{ id?: string; transaction?: { url?: string } }>('/charges', {
        amount: Number(input.amount.toFixed(3)),
        currency: input.currency,
        threeDSecure: true,
        save_card: false,
        description: input.description,
        customer: {
          first_name: input.customerName ?? 'COS Clinic',
          email: input.customerEmail ?? 'clinic@cos.local',
        },
        source: { id: 'src_all' },
        redirect: { url: input.successUrl },
        post: { url: input.cancelUrl },
        reference: { transaction: input.metadata.reference, order: input.clinicId },
        metadata: input.metadata,
      });
      return {
        success: true,
        provider: this.provider,
        checkoutUrl: data.transaction?.url ?? null,
        providerSessionId: data.id,
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { success: false, provider: this.provider, checkoutUrl: null, error: message };
    }
  }

  async getSubscription(providerSubscriptionId: string): Promise<ProviderSubscriptionResult> {
    // Tap recurring is merchant-level; single charges are tracked per invoice.
    void providerSubscriptionId;
    return {
      success: false,
      provider: this.provider,
      error: 'Tap does not expose hosted subscriptions; billing is invoice-driven',
    };
  }

  async updateSubscription(
    providerSubscriptionId: string,
    params: Record<string, unknown>,
  ): Promise<ProviderSubscriptionResult> {
    void providerSubscriptionId;
    void params;
    return {
      success: false,
      provider: this.provider,
      error: 'Tap does not support hosted subscription updates',
    };
  }

  async cancelSubscription(
    providerSubscriptionId: string,
    atPeriodEnd: boolean,
  ): Promise<ProviderSubscriptionResult> {
    void providerSubscriptionId;
    void atPeriodEnd;
    return {
      success: false,
      provider: this.provider,
      error: 'Tap does not support hosted subscription cancellation',
    };
  }

  async refundPayment(input: RefundInput): Promise<RefundResult> {
    try {
      const data = await this.request<{ id?: string }>('/refunds', {
        charge_id: input.providerPaymentId,
        amount: input.amount !== undefined ? Number(input.amount.toFixed(3)) : undefined,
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
    const signature = readHeader(input.headers, 'x-webhook-signature');
    if (!secret || !signature) {
      return {
        success: false,
        provider: this.provider,
        error: signature
          ? 'Tap webhook secret is not configured'
          : 'Missing x-webhook-signature header',
      };
    }

    const expected = await hmacBase64(secret, input.rawBody);
    if (!timingSafeEqualBase64(signature, expected)) {
      return { success: false, provider: this.provider, error: 'Tap signature verification failed' };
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
