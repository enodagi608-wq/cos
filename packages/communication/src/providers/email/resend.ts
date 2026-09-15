import type { IEmailProvider } from './interface';
import type { SendOptions, SendResult } from '../../types';

const RESEND_API_URL = 'https://api.resend.com/emails';

export interface ResendConfig {
  apiKey?: string;
  from?: string;
  replyTo?: string;
}

export class ResendEmailProvider implements IEmailProvider {
  readonly name = 'resend';

  constructor(private readonly config: ResendConfig = {}) {}

  async send(options: SendOptions): Promise<SendResult> {
    const { apiKey, from } = this.config;
    if (!apiKey) {
      return { success: false, provider: 'resend', error: 'Resend API key is not configured' };
    }
    if (!from) {
      return { success: false, provider: 'resend', error: 'Resend sender address is not configured' };
    }

    try {
      const response = await fetch(RESEND_API_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: options.to,
          subject: options.subject ?? 'COS notification',
          html: options.body,
          ...(this.config.replyTo ? { reply_to: this.config.replyTo } : {}),
        }),
      });

      if (!response.ok) {
        const text = await response.text().catch(() => '');
        return { success: false, provider: 'resend', error: `Resend API error ${response.status}: ${text}` };
      }

      const data = (await response.json().catch(() => ({}))) as { id?: string };
      return { success: true, provider: 'resend', providerMessageId: data.id };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { success: false, provider: 'resend', error: `Resend request failed: ${message}` };
    }
  }
}
