import type {
  CheckoutInput,
  CheckoutResult,
  CustomerInput,
  IPaymentProvider,
  PaymentProvider,
  PaymentProviderConfig,
  ProviderCustomerResult,
  ProviderSubscriptionResult,
  RefundInput,
  RefundResult,
  WebhookVerificationInput,
  WebhookVerifyResult,
} from '../types';

export abstract class BasePaymentProvider implements IPaymentProvider {
  abstract readonly provider: PaymentProvider;

  constructor(protected readonly config: PaymentProviderConfig = {}) {}

  abstract isConfigured(): boolean;
  abstract createCustomer(input: CustomerInput): Promise<ProviderCustomerResult>;
  abstract createCheckout(input: CheckoutInput): Promise<CheckoutResult>;
  abstract getSubscription(providerSubscriptionId: string): Promise<ProviderSubscriptionResult>;
  abstract updateSubscription(
    providerSubscriptionId: string,
    params: Record<string, unknown>,
  ): Promise<ProviderSubscriptionResult>;
  abstract cancelSubscription(
    providerSubscriptionId: string,
    atPeriodEnd: boolean,
  ): Promise<ProviderSubscriptionResult>;
  abstract refundPayment(input: RefundInput): Promise<RefundResult>;
  abstract verifyWebhook(input: WebhookVerificationInput): Promise<WebhookVerifyResult>;

  protected notConfigured(): never {
    throw new Error(`${this.provider} payment provider is not configured`);
  }
}
