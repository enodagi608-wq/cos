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

const MYFATOORAH_LIVE = 'https://api.myfatoorah.com';
const MYFATOORAH_TEST = 'https://api-sandbox.myfatoorah.com';

export class MyFatoorahPaymentProvider extends BasePaymentProvider {
  readonly provider = 'myfatoorah' as const;

  private get apiToken(): string | undefined {
    return this.config.apiToken;
  }

  private get webhookSecret(): string | undefined {
    return this.config.webhookSecret;
  }

  private get testMode(): boolean {
    return this.config.testMode !== 'false';
  }

  private get baseUrl(): string {
    return this.testMode ? MYFATOORAH_TEST : MYFATOORAH_LIVE;
  }

  isConfigured(): boolean {
    return Boolean(this.apiToken);
  }

  private async request<T>(path: string, body: Record<string, unknown>): Promise<T> {
    const apiToken = this.apiToken;
    if (!apiToken) this.notConfigured();

    const response = await fetch(`${this.baseUrl}${path}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    const text = await response.text().catch(() => '');
    if (!response.ok) {
      throw new Error(`MyFatoorah API error ${response.status}: ${text.slice(0, 300)}`);
    }
    return JSON.parse(text) as T;
  }

  async createCustomer(input: CustomerInput): Promise<ProviderCustomerResult> {
    // MyFatoorah identifies customers by email/phone on each payment (no customer object).
    // A synthetic identifier is returned for parity with the abstraction.
    void input;
    return {
      success: true,
      provider: this.provider,
      providerCustomerId: `mf-customer-${Date.now()}`,
    };
  }

  async createCheckout(input: CheckoutInput): Promise<CheckoutResult> {
    try {
      const body: Record<string, unknown> = {
        PaymentMethodId: 1, // Cards
        InvoiceValue: Number(input.amount.toFixed(2)),
        DisplayCurrencyIso: input.currency,
        CallbackUrl: input.successUrl,
        ErrorUrl: input.cancelUrl,
        Language: 'en',
        CustomerEmail: input.customerEmail,
        CustomerReference: input.clinicId,
        MobileCountryCode: '+966',
        CustomerMobile: undefined,
      };
      if (input.subscription) {
        // Recurring billing model (monthly/weekly/yearly cycles)
        body.RecurringModel = input.subscription.interval === 'year' ? 'Yearly' : 'Monthly';
      }

      const data = await this.request<{ IsSuccess: boolean; PaymentURL?: string; InvoiceId?: number; Message?: string }>(
        '/v2/ExecutePayment',
        body,
      );

      if (!data.IsSuccess) {
        return {
          success: false,
          provider: this.provider,
          checkoutUrl: null,
          error: data.Message ?? 'MyFatoorah payment could not be initiated',
        };
      }

      return {
        success: true,
        provider: this.provider,
        checkoutUrl: data.PaymentURL ?? null,
        providerSessionId: data.InvoiceId !== undefined ? String(data.InvoiceId) : undefined,
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { success: false, provider: this.provider, checkoutUrl: null, error: message };
    }
  }

  async getSubscription(providerSubscriptionId: string): Promise<ProviderSubscriptionResult> {
    try {
      const data = await this.request<{ Data: { SubscriptionId: string; Status: string } }>(
        '/v2/GetSubscription',
        { SubscriptionId: providerSubscriptionId },
      );
      return {
        success: true,
        provider: this.provider,
        providerSubscriptionId: data.Data.SubscriptionId,
        status: data.Data.Status,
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
      const data = await this.request<{ Data: { SubscriptionId: string; Status: string } }>(
        '/v2/UpdateSubscription',
        { SubscriptionId: providerSubscriptionId, ...params },
      );
      return {
        success: true,
        provider: this.provider,
        providerSubscriptionId: data.Data.SubscriptionId,
        status: data.Data.Status,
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
    return this.updateSubscription(providerSubscriptionId, {
      CancelRecurring: true,
      AtPeriodEnd: atPeriodEnd,
    });
  }

  async refundPayment(input: RefundInput): Promise<RefundResult> {
    try {
      const data = await this.request<{ IsSuccess: boolean; Data?: { RefundId?: string }; Message?: string }>(
        '/v2/MakeRefund',
        {
          Key: input.providerPaymentId,
          KeyType: 'PaymentId',
          Amount: Number(input.amount?.toFixed(2) ?? 0),
          Comment: input.reason,
        },
      );
      if (!data.IsSuccess) {
        return {
          success: false,
          provider: this.provider,
          error: data.Message ?? 'MyFatoorah refund failed',
        };
      }
      return { success: true, provider: this.provider, refundId: data.Data?.RefundId };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { success: false, provider: this.provider, error: message };
    }
  }

  async verifyWebhook(input: WebhookVerificationInput): Promise<WebhookVerifyResult> {
    const secret = input.secret ?? this.webhookSecret;
    const signature = readHeader(input.headers, 'MyFatoorah-Signature');
    if (!secret || !signature) {
      return {
        success: false,
        provider: this.provider,
        error: signature
          ? 'MyFatoorah webhook secret is not configured'
          : 'Missing MyFatoorah-Signature header',
      };
    }

    const expected = await hmacHex(secret, input.rawBody);
    if (!timingSafeEqualHex(signature, expected)) {
      return { success: false, provider: this.provider, error: 'MyFatoorah signature verification failed' };
    }

    let event: { EventType?: string; Id?: string; Data?: unknown };
    try {
      event = JSON.parse(input.rawBody) as { EventType?: string; Id?: string; Data?: unknown };
    } catch {
      return { success: false, provider: this.provider, error: 'Invalid webhook JSON payload' };
    }

    return {
      success: true,
      provider: this.provider,
      eventType: event.EventType,
      providerEventId: event.Id,
      data: event.Data,
    };
  }
}
