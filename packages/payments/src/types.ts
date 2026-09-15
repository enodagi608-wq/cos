export type PaymentProvider = 'stripe' | 'myfatoorah' | 'paymob' | 'tap' | 'none';

export type BillingInterval = 'month' | 'year';

export interface PaymentProviderConfig {
  [key: string]: string | undefined;
}

export interface CheckoutInput {
  amount: number;
  currency: string;
  description: string;
  clinicId: string;
  metadata: Record<string, string>;
  successUrl: string;
  cancelUrl: string;
  customerEmail?: string;
  customerName?: string;
  subscription?: {
    interval: BillingInterval;
    planCode: string;
    planName: string;
  };
}

export interface CheckoutResult {
  success: boolean;
  provider: PaymentProvider;
  checkoutUrl: string | null;
  providerSessionId?: string;
  error?: string;
}

export interface CustomerInput {
  email?: string;
  name?: string;
  clinicId: string;
  metadata: Record<string, string>;
}

export interface ProviderCustomerResult {
  success: boolean;
  provider: PaymentProvider;
  providerCustomerId?: string;
  error?: string;
}

export interface ProviderSubscriptionResult {
  success: boolean;
  provider: PaymentProvider;
  providerSubscriptionId?: string;
  status?: string;
  currentPeriodEnd?: string;
  error?: string;
}

export interface RefundInput {
  providerPaymentId: string;
  amount?: number;
  reason?: string;
}

export interface RefundResult {
  success: boolean;
  provider: PaymentProvider;
  refundId?: string;
  error?: string;
}

export interface WebhookVerificationInput {
  provider: PaymentProvider;
  rawBody: string;
  headers: Record<string, string | string[] | undefined>;
  secret?: string;
}

export interface WebhookVerifyResult {
  success: boolean;
  provider: PaymentProvider;
  eventType?: string;
  providerEventId?: string;
  data?: unknown;
  error?: string;
}

export interface IPaymentProvider {
  readonly provider: PaymentProvider;
  isConfigured(): boolean;
  createCustomer(input: CustomerInput): Promise<ProviderCustomerResult>;
  createCheckout(input: CheckoutInput): Promise<CheckoutResult>;
  getSubscription(providerSubscriptionId: string): Promise<ProviderSubscriptionResult>;
  updateSubscription(
    providerSubscriptionId: string,
    params: Record<string, unknown>,
  ): Promise<ProviderSubscriptionResult>;
  cancelSubscription(providerSubscriptionId: string, atPeriodEnd: boolean): Promise<ProviderSubscriptionResult>;
  refundPayment(input: RefundInput): Promise<RefundResult>;
  verifyWebhook(input: WebhookVerificationInput): Promise<WebhookVerifyResult>;
}
