import { InvalidKnowledgeProposalCursorError } from "../../knowledge.errors";
import {
  decodeCreatedAtIdCursor,
  encodeCreatedAtIdCursor,
  type CreatedAtIdCursorPayload,
} from "../shared/created-at-id-cursor";

export type KnowledgeProposalCursorPayload = CreatedAtIdCursorPayload;

export function encodeKnowledgeProposalCursor(
  cursor: KnowledgeProposalCursorPayload,
): string {
  return encodeCreatedAtIdCursor(cursor);
}

export function decodeKnowledgeProposalCursor(raw: string): {
  createdAt: Date;
  id: string;
} {
  return decodeCreatedAtIdCursor(
    raw,
    (message) =>
      new InvalidKnowledgeProposalCursorError(
        message ?? "Invalid knowledge proposal cursor",
      ),
  );
}
