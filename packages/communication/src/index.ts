export type { IWhatsAppProvider } from './providers/whatsapp/interface';
export type { IEmailProvider } from './providers/email/interface';
export type { ISmsProvider } from './providers/sms/interface';
export type { CommunicationProvider, Channel, SendOptions, SendResult, ProviderConfig, DispatchResult } from './types';
export { MetaWhatsAppProvider } from './providers/whatsapp/meta';
export { ResendEmailProvider } from './providers/email/resend';
export { TwilioSmsProvider, normalizePhoneNumber } from './providers/sms/twilio';
export { ConsoleProvider } from './providers/console';
export {
  createProvider,
  renderTemplate,
  renderTemplateStrict,
  extractVariables,
  sendViaChannel,
  fallbackChainFor,
  isProviderConfigured,
} from './engine';
