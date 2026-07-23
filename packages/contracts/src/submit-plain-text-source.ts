export type SubmitPlainTextSourceResponse = {
  id: string;
  brainId: string;
  type: "PLAIN_TEXT";
  status: "ACTIVE";
  title: string | null;
  content: string;
  submittedById: string;
  createdAt: string;
};
