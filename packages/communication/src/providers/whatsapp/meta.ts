import type { IWhatsAppProvider } from './interface';
import type { SendOptions, SendResult } from '../../types';

const META_GRAPH_URL = 'https://graph.facebook.com/v21.0';

export interface MetaConfig {
  accessToken?: string;
  phoneNumberId?: string;
}

export class MetaWhatsAppProvider implements IWhatsAppProvider {
  readonly name = 'meta';

  constructor(private readonly config: MetaConfig = {}) {}

  private get baseUrl(): string {
    return `${META_GRAPH_URL}/${this.config.phoneNumberId ?? ''}/messages`;
  }

  private async postMessage(payload: Record<string, unknown>): Promise<SendResult> {
    const { accessToken, phoneNumberId } = this.config;
    if (!accessToken || !phoneNumberId) {
      return { success: false, provider: 'meta', error: 'Meta WhatsApp credentials are not configured' };
    }

    try {
      const response = await fetch(this.baseUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const text = await response.text().catch(() => '');
        return { success: false, provider: 'meta', error: `Meta API error ${response.status}: ${text}` };
      }

      const data = (await response.json().catch(() => ({}))) as { messages?: Array<{ id?: string }> };
      return { success: true, provider: 'meta', providerMessageId: data.messages?.[0]?.id };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { success: false, provider: 'meta', error: `Meta request failed: ${message}` };
    }
  }

  private formatRecipient(phone: string): string {
    const digits = phone.replace(/[^\d]/g, '');
    return digits || phone.trim();
  }

  async sendTemplate(options: SendOptions): Promise<SendResult> {
    const [templateName, ...langParts] = (options.templateId ?? '').split('|');
    return this.postMessage({
      messaging_product: 'whatsapp',
      to: this.formatRecipient(options.to),
      type: 'template',
      template: {
        name: templateName || undefined,
        language: { code: langParts.join('|') || 'en' },
      },
    });
  }

  async sendText(options: SendOptions): Promise<SendResult> {
    return this.postMessage({
      messaging_product: 'whatsapp',
      to: this.formatRecipient(options.to),
      type: 'text',
      text: { body: options.body },
    });
  }

  verifyWebhook(payload: unknown): boolean {
    if (typeof payload !== 'object' || payload === null) return false;
    const p = payload as { object?: unknown; entry?: unknown };
    return p.object === 'whatsapp_business_account' && Array.isArray(p.entry);
  }
}
