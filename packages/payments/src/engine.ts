import type {
  IPaymentProvider,
  PaymentProvider,
  PaymentProviderConfig,
  WebhookVerificationInput,
  WebhookVerifyResult,
} from './types';
import { StripePaymentProvider } from './providers/stripe';
import { MyFatoorahPaymentProvider } from './providers/myfatoorah';
import { PaymobPaymentProvider } from './providers/paymob';
import { TapPaymentProvider } from './providers/tap';
import { NonePaymentProvider } from './providers/none';

export function createPaymentProvider(
  provider: PaymentProvider,
  config: PaymentProviderConfig = {},
): IPaymentProvider {
  switch (provider) {
    case 'stripe':
      return new StripePaymentProvider({
        apiKey: config.apiKey,
        webhookSecret: config.webhookSecret,
      });
    case 'myfatoorah':
      return new MyFatoorahPaymentProvider({
        apiToken: config.apiToken,
        webhookSecret: config.webhookSecret,
        testMode: config.testMode,
      });
    case 'paymob':
      return new PaymobPaymentProvider({
        apiKey: config.apiKey,
        hmacSecret: config.hmacSecret,
        integrationId: config.integrationId,
        iframeId: config.iframeId,
      });
    case 'tap':
      return new TapPaymentProvider({
        apiKey: config.apiKey,
        webhookSecret: config.webhookSecret,
      });
    case 'none':
      return new NonePaymentProvider();
    default:
      return new NonePaymentProvider();
  }
}

export function isPaymentProviderConfigured(
  provider: PaymentProvider,
  config: PaymentProviderConfig = {},
): boolean {
  return createPaymentProvider(provider, config).isConfigured();
}

/** Verify a webhook payload against the provider's signature scheme. */
export async function verifyWebhookSignature(
  input: WebhookVerificationInput,
): Promise<WebhookVerifyResult> {
  const provider = createPaymentProvider(input.provider);
  return provider.verifyWebhook(input);
}
