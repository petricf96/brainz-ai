import { Inject, Injectable, OnModuleInit } from "@nestjs/common";
import { OUTBOX_HANDLERS } from "./outbox-handlers.token";
import type { OutboxMessageHandler } from "./outbox-message-handler";

@Injectable()
export class OutboxHandlerRegistry implements OnModuleInit {
  private readonly handlersByEventName = new Map<string, OutboxMessageHandler>();

  constructor(
    @Inject(OUTBOX_HANDLERS)
    private readonly handlers: OutboxMessageHandler[],
  ) {}

  onModuleInit(): void {
    for (const handler of this.handlers) {
      this.register(handler);
    }
  }

  register(handler: OutboxMessageHandler): void {
    if (this.handlersByEventName.has(handler.eventName)) {
      throw new Error(
        `Duplicate outbox handler registration for event "${handler.eventName}"`,
      );
    }

    this.handlersByEventName.set(handler.eventName, handler);
  }

  get(eventName: string): OutboxMessageHandler | undefined {
    return this.handlersByEventName.get(eventName);
  }
}
