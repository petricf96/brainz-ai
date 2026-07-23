export type EnqueueOutboxMessageInput = {
  eventName: string;
  aggregateType: string;
  aggregateId: string;
  payload: unknown;
  occurredAt?: Date;
  availableAt?: Date;
};
