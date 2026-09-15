import type { Channel, CommunicationProvider, DispatchResult, ProviderConfig, SendOptions, SendResult } from './types';
import { ResendEmailProvider } from './providers/email/resend';
import { TwilioSmsProvider } from './providers/sms/twilio';
import { MetaWhatsAppProvider } from './providers/whatsapp/meta';
import { ConsoleProvider } from './providers/console';

const VARIABLE_PATTERN = /\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g;

export function extractVariables(templateBody: string): string[] {
  const names = new Set<string>();
  for (const match of templateBody.matchAll(VARIABLE_PATTERN)) {
    const name = match[1];
    if (name) names.add(name);
  }
  return Array.from(names);
}

export function renderTemplate(templateBody: string, variables: Record<string, string | number> = {}): string {
  return templateBody.replace(VARIABLE_PATTERN, (match, name: string) => {
    const value = variables[name];
    if (value === undefined || value === null) return match;
    return String(value);
  });
}

export function renderTemplateStrict(
  templateBody: string,
  variables: Record<string, string | number> = {},
): { rendered: string; missing: string[] } {
  const missing = new Set<string>();
  const rendered = templateBody.replace(VARIABLE_PATTERN, (match, name: string) => {
    const value = variables[name];
    if (value === undefined || value === null) {
      missing.add(name);
      return match;
    }
    return String(value);
  });
  return { rendered, missing: Array.from(missing) };
}

export function createProvider(
  provider: CommunicationProvider,
  config: ProviderConfig = {},
): ResendEmailProvider | TwilioSmsProvider | MetaWhatsAppProvider | ConsoleProvider {
  switch (provider) {
    case 'resend':
      return new ResendEmailProvider({
        apiKey: config.apiKey,
        from: config.from,
        replyTo: config.replyTo,
      });
    case 'twilio':
      return new TwilioSmsProvider({
        accountSid: config.accountSid,
        authToken: config.authToken,
        fromNumber: config.fromNumber,
      });
    case 'meta':
      return new MetaWhatsAppProvider({
        accessToken: config.accessToken,
        phoneNumberId: config.phoneNumberId,
      });
    case 'console':
      return new ConsoleProvider();
    default:
      return new ConsoleProvider();
  }
}

export function fallbackChainFor(channel: Channel): CommunicationProvider[] {
  switch (channel) {
    case 'email':
      return ['resend', 'console'];
    case 'sms':
      return ['twilio', 'console'];
    case 'whatsapp':
      return ['meta', 'console'];
    default:
      return ['console'];
  }
}

export async function sendViaChannel(  channel: Channel,
  options: SendOptions,
  configs: Partial<Record<CommunicationProvider, ProviderConfig>> = {},
  chain: CommunicationProvider[] = fallbackChainFor(channel),
): Promise<DispatchResult> {
  const attempts: DispatchResult['attempts'] = [];

  for (const providerName of chain) {
    const provider = createProvider(providerName, configs[providerName] ?? {});
    let result: SendResult;
    if (provider instanceof MetaWhatsAppProvider) {
      result = options.templateId ? await provider.sendTemplate(options) : await provider.sendText(options);
    } else if (provider instanceof ConsoleProvider) {
      result = await provider.send(channel, options);
    } else {
      result = await provider.send(options);
    }

    attempts.push({ provider: providerName, success: result.success, error: result.error });
    if (result.success) return { ...result, attempts };
  }

  const last = attempts[attempts.length - 1];
  return {
    success: false,
    provider: chain[chain.length - 1] ?? 'console',
    error: last?.error ?? 'All providers failed',
    attempts,
  };
}

export function isProviderConfigured(provider: CommunicationProvider, config: ProviderConfig = {}): boolean {
  switch (provider) {
    case 'resend':
      return Boolean(config.apiKey && config.from);
    case 'twilio':
      return Boolean(config.accountSid && config.authToken && config.fromNumber);
    case 'meta':
      return Boolean(config.accessToken && config.phoneNumberId);
    case 'console':
      return true;
    default:
      return false;
  }
}
