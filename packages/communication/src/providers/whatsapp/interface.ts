import type { SendOptions, SendResult } from '../../types';

export interface IWhatsAppProvider {
  readonly name: string;
  sendTemplate(options: SendOptions): Promise<SendResult>;
  sendText(options: SendOptions): Promise<SendResult>;
  verifyWebhook(payload: unknown): boolean;
}
