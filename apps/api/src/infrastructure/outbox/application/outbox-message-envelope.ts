export type OutboxMessageEnvelope = {
  id: string;
  eventName: string;
  aggregateType: string;
  aggregateId: string;
  payload: unknown;
  occurredAt: Date;
  attempts: number;
};
