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

/**
 * Manual / offline billing. Used when no gateway is configured:
 * invoices are marked paid manually by clinic owners or super admins.
 */
export class NonePaymentProvider extends BasePaymentProvider {
  readonly provider = 'none' as const;

  isConfigured(): boolean {
    return true;
  }

  async createCustomer(input: CustomerInput): Promise<ProviderCustomerResult> {
    void input;
    return { success: true, provider: this.provider };
  }

  async createCheckout(input: CheckoutInput): Promise<CheckoutResult> {
    if (typeof console !== 'undefined') {
      console.info(
        `[COS PAYMENTS] manual checkout requested for clinic ${input.clinicId} (${input.amount} ${input.currency})`,
      );
    }
    return { success: true, provider: this.provider, checkoutUrl: null };
  }

  async getSubscription(providerSubscriptionId: string): Promise<ProviderSubscriptionResult> {
    void providerSubscriptionId;
    return { success: false, provider: this.provider, error: 'Manual billing has no provider subscriptions' };
  }

  async updateSubscription(
    providerSubscriptionId: string,
    params: Record<string, unknown>,
  ): Promise<ProviderSubscriptionResult> {
    void providerSubscriptionId;
    void params;
    return { success: false, provider: this.provider, error: 'Manual billing has no provider subscriptions' };
  }

  async cancelSubscription(
    providerSubscriptionId: string,
    atPeriodEnd: boolean,
  ): Promise<ProviderSubscriptionResult> {
    void providerSubscriptionId;
    void atPeriodEnd;
    return { success: false, provider: this.provider, error: 'Manual billing has no provider subscriptions' };
  }

  async refundPayment(input: RefundInput): Promise<RefundResult> {
    void input;
    return { success: false, provider: this.provider, error: 'Manual billing does not process refunds' };
  }

  async verifyWebhook(input: WebhookVerificationInput): Promise<WebhookVerifyResult> {
    void input;
    return { success: false, provider: this.provider, error: 'Provider "none" does not process webhooks' };
  }
}
