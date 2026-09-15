export type CommunicationProvider = 'meta' | 'twilio' | '360dialog' | 'resend' | 'custom' | 'console';

export type Channel = 'email' | 'sms' | 'whatsapp' | 'push';

export interface SendOptions {
  to: string;
  subject?: string;
  body: string;
  templateId?: string;
  variables?: Record<string, string>;
}

export interface SendResult {
  success: boolean;
  provider: CommunicationProvider;
  providerMessageId?: string;
  error?: string;
}

export interface ProviderConfig {
  [key: string]: string | undefined;
}

export interface ProviderContext {
  provider: CommunicationProvider;
  config: ProviderConfig;
}

export interface DispatchResult extends SendResult {
  attempts: Array<{ provider: CommunicationProvider; success: boolean; error?: string }>;
}
