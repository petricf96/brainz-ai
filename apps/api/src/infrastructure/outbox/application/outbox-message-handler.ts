import type { OutboxMessageEnvelope } from "./outbox-message-envelope";

export interface OutboxMessageHandler {
  readonly eventName: string;

  handle(message: OutboxMessageEnvelope): Promise<void>;
}
