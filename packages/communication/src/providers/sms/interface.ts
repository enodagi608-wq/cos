import type { SendOptions, SendResult } from '../../types';

export interface ISmsProvider {
  readonly name: string;
  send(options: SendOptions): Promise<SendResult>;
}
