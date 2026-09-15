import type { SendOptions, SendResult } from '../../types';

export interface IEmailProvider {
  readonly name: string;
  send(options: SendOptions): Promise<SendResult>;
}
