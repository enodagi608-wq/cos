import type { Channel, SendOptions, SendResult } from '../types';

export class ConsoleProvider {
  readonly name = 'console';

  async send(channel: Channel, options: SendOptions): Promise<SendResult> {
    const meta = {
      channel,
      to: options.to,
      subject: options.subject ?? null,
      body: options.body,
    };
    const line = `[console:${channel}] ${options.subject ?? options.body.slice(0, 60)} -> ${options.to}`;
    if (typeof console !== 'undefined') {
      console.info(`[COS COMMUNICATION] ${line}`);
      if (process.env.NODE_ENV !== 'production') {
        console.info(JSON.stringify(meta, null, 2));
      }
    }
    return { success: true, provider: 'console', providerMessageId: `console-${Date.now()}` };
  }
}
