import { InvalidMemoryCursorError } from "../../knowledge.errors";
import {
  decodeCreatedAtIdCursor,
  encodeCreatedAtIdCursor,
  type CreatedAtIdCursorPayload,
} from "../shared/created-at-id-cursor";

export type MemoryCursorPayload = CreatedAtIdCursorPayload;

export function encodeMemoryCursor(cursor: MemoryCursorPayload): string {
  return encodeCreatedAtIdCursor(cursor);
}

export function decodeMemoryCursor(raw: string): {
  createdAt: Date;
  id: string;
} {
  return decodeCreatedAtIdCursor(
    raw,
    (message) => new InvalidMemoryCursorError(message ?? "Invalid memory cursor"),
  );
}
