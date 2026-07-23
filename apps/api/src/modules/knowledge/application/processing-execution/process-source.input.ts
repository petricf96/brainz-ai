export type ProcessSourceInput = {
  processingRunId: string;
  sourceId: string;
  brainId: string;
  sourceType: "PLAIN_TEXT";
  content: string;
};
