import type { ISmsProvider } from './interface';
import type { SendOptions, SendResult } from '../../types';

const TWILIO_API_URL = 'https://api.twilio.com/2010-04-01/Accounts';

export interface TwilioConfig {
  accountSid?: string;
  authToken?: string;
  fromNumber?: string;
}

export function normalizePhoneNumber(phone: string): string {
  const trimmed = phone.trim();
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/[^\d]/g, '');
  if (!digits) return '';
  return hasPlus ? `+${digits}` : digits;
}

export class TwilioSmsProvider implements ISmsProvider {
  readonly name = 'twilio';

  constructor(private readonly config: TwilioConfig = {}) {}

  async send(options: SendOptions): Promise<SendResult> {
    const accountSid = this.config.accountSid?.trim();
    const authToken = this.config.authToken?.trim();
    const fromNumber = this.config.fromNumber ? normalizePhoneNumber(this.config.fromNumber) : '';
    const toNumber = normalizePhoneNumber(options.to ?? '');
    const body = options.body?.trim() ?? '';

    if (!accountSid || !authToken || !fromNumber) {
      return { success: false, provider: 'twilio', error: 'Twilio credentials are not configured' };
    }

    if (!toNumber) {
      return { success: false, provider: 'twilio', error: 'Recipient phone number is invalid' };
    }

    if (!body) {
      return { success: false, provider: 'twilio', error: 'SMS body is empty' };
    }

    try {
      const params = new URLSearchParams({
        To: toNumber,
        From: fromNumber,
        Body: body,
      });

      const response = await fetch(
        `${TWILIO_API_URL}/${encodeURIComponent(accountSid)}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString('base64')}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: params.toString(),
          ...(typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal
            ? { signal: AbortSignal.timeout(10_000) }
            : {}),
        },
      );

      if (!response.ok) {
        const text = await response.text().catch(() => '');
        let detail = text;
        try {
          const parsed = JSON.parse(text) as { message?: string; code?: number };
          if (parsed.message) {
            detail = parsed.code ? `${parsed.message} (code ${parsed.code})` : parsed.message;
          }
        } catch {
          // Keep raw error text when Twilio response is non-JSON.
        }
        return {
          success: false,
          provider: 'twilio',
          error: `Twilio API error ${response.status}: ${detail}`,
        };
      }

      const data = (await response.json().catch(() => ({}))) as { sid?: string };
      return { success: true, provider: 'twilio', providerMessageId: data.sid };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { success: false, provider: 'twilio', error: `Twilio request failed: ${message}` };
    }
  }
}
