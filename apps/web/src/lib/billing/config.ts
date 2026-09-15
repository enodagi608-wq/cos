import type { PaymentProvider } from '@cos/shared';
import { createPaymentProvider, isPaymentProviderConfigured } from '@cos/payments';
import type { PaymentProviderConfig } from '@cos/payments';

/**
 * Payment provider configuration from environment variables.
 * Secrets live in env (rotated via env rotation + platform_events audit),
 * never in the database.
 */

export function getPaymentProviderConfig(provider: PaymentProvider): PaymentProviderConfig {
  switch (provider) {
    case 'stripe':
      return {
        apiKey: process.env.STRIPE_SECRET_KEY,
        webhookSecret: process.env.STRIPE_WEBHOOK_SECRET,
      };
    case 'myfatoorah':
      return {
        apiToken: process.env.MYFATOORAH_API_TOKEN,
        webhookSecret: process.env.MYFATOORAH_WEBHOOK_SECRET,
        testMode: process.env.MYFATOORAH_TEST_MODE ?? 'true',
      };
    case 'paymob':
      return {
        apiKey: process.env.PAYMOB_API_KEY,
        hmacSecret: process.env.PAYMOB_HMAC_SECRET,
        integrationId: process.env.PAYMOB_INTEGRATION_ID,
        iframeId: process.env.PAYMOB_IFRAME_ID,
      };
    case 'tap':
      return {
        apiKey: process.env.TAP_SECRET_KEY,
        webhookSecret: process.env.TAP_WEBHOOK_SECRET,
      };
    default:
      return {};
  }
}

/** First configured gateway in priority order; falls back to manual billing. */
export function getActivePaymentProvider(): PaymentProvider {
  const priority: PaymentProvider[] = ['stripe', 'myfatoorah', 'paymob', 'tap'];
  for (const provider of priority) {
    if (isPaymentProviderConfigured(provider, getPaymentProviderConfig(provider))) {
      return provider;
    }
  }
  return 'none';
}

export function getBillingUrls(): { successUrl: string; cancelUrl: string } {
  const base = process.env.NEXT_PUBLIC_APP_URL ?? process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';
  return {
    successUrl: `${base}/subscription?payment=success`,
    cancelUrl: `${base}/subscription?payment=cancelled`,
  };
}

/** Webhook route for the configured provider. */
export function getWebhookUrl(provider: PaymentProvider): string {
  const base = process.env.NEXT_PUBLIC_APP_URL ?? process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';
  return `${base}/api/webhooks/payments?provider=${provider}`;
}

/** Build a provider instance for the currently active gateway. */
export function activePaymentProvider() {
  return createPaymentProvider(getActivePaymentProvider(), getPaymentProviderConfig(getActivePaymentProvider()));
}
