export type RetryProcessingRunResponse = {
  processingRun: {
    id: string;
    sourceId: string;
    status: "PENDING";
    trigger: "MANUAL_RETRY";
    attemptNumber: number;
    createdAt: string;
  };
};
