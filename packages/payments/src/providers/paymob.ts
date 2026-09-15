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
import { hmacHex, timingSafeEqualHex } from '../crypto';

const PAYMOB_ACCEPT = 'https://accept.paymob.com/api';

/**
 * Paymob webhook signature: HMAC-SHA512 over the concatenation of the
 * transaction object's documented fields, in exact order.
 */
const HMAC_FIELDS = [
  'amount_cents',
  'created_at',
  'currency',
  'error_occurred',
  'has_transaction',
  'id',
  'integration_id',
  'is_3d_secure',
  'is_auth',
  'is_capture',
  'is_refunded',
  'is_standalone_payment',
  'is_voided',
  'order.id',
  'owner',
  'pending',
  'source_data.pan',
  'source_data.sub_type',
  'source_data.type',
  'success',
] as const;

function readNested(obj: Record<string, unknown>, path: string): string {
  const parts = path.split('.');
  let current: unknown = obj;
  for (const part of parts) {
    if (typeof current !== 'object' || current === null) return '';
    current = (current as Record<string, unknown>)[part];
  }
  return current === undefined || current === null ? '' : String(current);
}

function paymobHmacPayload(obj: Record<string, unknown>): string {
  return HMAC_FIELDS.map((field) => readNested(obj, field)).join('');
}

function toMinorUnits(amount: number): number {
  return Math.round(amount * 100);
}

export class PaymobPaymentProvider extends BasePaymentProvider {
  readonly provider = 'paymob' as const;

  private get apiKey(): string | undefined {
    return this.config.apiKey;
  }

  private get hmacSecret(): string | undefined {
    return this.config.hmacSecret;
  }

  private get integrationId(): number | undefined {
    const value = this.config.integrationId;
    if (!value) return undefined;
    return Number(value);
  }

  private get iframeId(): string | undefined {
    return this.config.iframeId;
  }

  isConfigured(): boolean {
    return Boolean(this.apiKey);
  }

  private async authToken(): Promise<string> {
    const apiKey = this.apiKey;
    if (!apiKey) this.notConfigured();

    const response = await fetch(`${PAYMOB_ACCEPT}/auth/tokens`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ api_key: apiKey }),
    });
    const text = await response.text().catch(() => '');
    if (!response.ok) {
      throw new Error(`Paymob auth error ${response.status}: ${text.slice(0, 300)}`);
    }
    const data = JSON.parse(text) as { token?: string };
    if (!data.token) throw new Error('Paymob returned no auth token');
    return data.token;
  }

  async createCustomer(input: CustomerInput): Promise<ProviderCustomerResult> {
    // Paymob binds billing data per order; no persistent customer object.
    void input;
    return {
      success: true,
      provider: this.provider,
      providerCustomerId: `paymob-customer-${Date.now()}`,
    };
  }

  async createCheckout(input: CheckoutInput): Promise<CheckoutResult> {
    const integrationId = this.integrationId;
    const iframeId = this.iframeId;
    if (!integrationId || !iframeId) {
      return {
        success: false,
        provider: this.provider,
        checkoutUrl: null,
        error: 'Paymob integration_id and iframe_id must be configured',
      };
    }

    try {
      const token = await this.authToken();

      const orderResponse = await fetch(`${PAYMOB_ACCEPT}/ecommerce/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          auth_token: token,
          delivery_needed: false,
          amount_cents: toMinorUnits(input.amount),
          currency: input.currency.toUpperCase(),
          merchant_order_id: `${input.clinicId.slice(0, 24)}-${Date.now()}`,
          items: [
            {
              name: input.description,
              amount_cents: toMinorUnits(input.amount),
              description: input.description,
              quantity: 1,
            },
          ],
        }),
      });
      const orderText = await orderResponse.text().catch(() => '');
      if (!orderResponse.ok) {
        throw new Error(`Paymob order error ${orderResponse.status}: ${orderText.slice(0, 300)}`);
      }
      const order = JSON.parse(orderText) as { id?: number };

      const keyResponse = await fetch(`${PAYMOB_ACCEPT}/acceptance/payment_keys`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          auth_token: token,
          amount_cents: toMinorUnits(input.amount),
          currency: input.currency.toUpperCase(),
          order_id: order.id,
          billing_data: {
            email: input.customerEmail ?? 'clinic@cos.local',
            first_name: input.customerName ?? 'COS',
            last_name: 'Clinic',
            phone_number: '01000000000',
            apartment: '1',
            floor: '1',
            street: 'N/A',
            building: '1',
            shipping_method: 'PKG',
            postal_code: '00000',
            city: 'N/A',
            country: 'SA',
            state: 'N/A',
          },
          integration_id: integrationId,
          lock_order_when_paid: true,
          metadata: input.metadata,
        }),
      });
      const keyText = await keyResponse.text().catch(() => '');
      if (!keyResponse.ok) {
        throw new Error(`Paymob payment key error ${keyResponse.status}: ${keyText.slice(0, 300)}`);
      }
      const keyData = JSON.parse(keyText) as { token?: string };

      return {
        success: true,
        provider: this.provider,
        checkoutUrl: `https://accept.paymob.com/api/acceptance/iframes/${iframeId}?payment_token=${encodeURIComponent(keyData.token ?? '')}`,
        providerSessionId: order.id !== undefined ? String(order.id) : undefined,
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { success: false, provider: this.provider, checkoutUrl: null, error: message };
    }
  }

  async getSubscription(providerSubscriptionId: string): Promise<ProviderSubscriptionResult> {
    void providerSubscriptionId;
    // Paymob does not expose hosted subscriptions through the public Accept API.
    return {
      success: false,
      provider: this.provider,
      error: 'Paymob does not expose subscription objects; billing is invoice-driven',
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
      error: 'Paymob does not support hosted subscription updates',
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
      error: 'Paymob does not support hosted subscription cancellation',
    };
  }

  async refundPayment(input: RefundInput): Promise<RefundResult> {
    try {
      const token = await this.authToken();
      const response = await fetch(`${PAYMOB_ACCEPT}/acceptance/void_refund/refund`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          auth_token: token,
          transaction_id: Number(input.providerPaymentId),
          amount_cents: input.amount !== undefined ? toMinorUnits(input.amount) : undefined,
        }),
      });
      const text = await response.text().catch(() => '');
      if (!response.ok) {
        throw new Error(`Paymob refund error ${response.status}: ${text.slice(0, 300)}`);
      }
      return { success: true, provider: this.provider };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { success: false, provider: this.provider, error: message };
    }
  }

  async verifyWebhook(input: WebhookVerificationInput): Promise<WebhookVerifyResult> {
    const secret = input.secret ?? this.hmacSecret;
    if (!secret) {
      return { success: false, provider: this.provider, error: 'Paymob HMAC secret is not configured' };
    }

    let payload: { hmac?: string; type?: string; obj?: Record<string, unknown> };
    try {
      payload = JSON.parse(input.rawBody) as { hmac?: string; type?: string; obj?: Record<string, unknown> };
    } catch {
      return { success: false, provider: this.provider, error: 'Invalid webhook JSON payload' };
    }

    const provided = payload.hmac;
    if (!provided || !payload.obj) {
      return {
        success: false,
        provider: this.provider,
        error: 'Paymob webhook is missing hmac or obj fields',
      };
    }

    const expected = await hmacHex(secret, paymobHmacPayload(payload.obj), 'SHA-512');
    if (!timingSafeEqualHex(provided, expected)) {
      return { success: false, provider: this.provider, error: 'Paymob signature verification failed' };
    }

    return {
      success: true,
      provider: this.provider,
      eventType: payload.type ?? 'transaction',
      providerEventId: String(payload.obj.id ?? ''),
      data: payload.obj,
    };
  }
}
