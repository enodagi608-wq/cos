import type { ISmsProvider } from './interface';
import type { SendOptions, SendResult } from '../../types';

const TWILIO_API_URL = 'https://api.twilio.com/2010-04-01/Accounts';

export interface TwilioConfig {
  accountSid?: string;
  authToken?: string;
  fromNumber?: string;
}

export class TwilioSmsProvider implements ISmsProvider {
  readonly name = 'twilio';

  constructor(private readonly config: TwilioConfig = {}) {}

  async send(options: SendOptions): Promise<SendResult> {
    const { accountSid, authToken, fromNumber } = this.config;
    if (!accountSid || !authToken || !fromNumber) {
      return { success: false, provider: 'twilio', error: 'Twilio credentials are not configured' };
    }

    try {
      const params = new URLSearchParams({
        To: options.to,
        From: fromNumber,
        Body: options.body,
      });

      const response = await fetch(`${TWILIO_API_URL}/${accountSid}/Messages.json`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString('base64')}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params.toString(),
      });

      if (!response.ok) {
        const text = await response.text().catch(() => '');
        return { success: false, provider: 'twilio', error: `Twilio API error ${response.status}: ${text}` };
      }

      const data = (await response.json().catch(() => ({}))) as { sid?: string };
      return { success: true, provider: 'twilio', providerMessageId: data.sid };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { success: false, provider: 'twilio', error: `Twilio request failed: ${message}` };
    }
  }
}
