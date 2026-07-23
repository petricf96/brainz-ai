export type CreatedAtIdCursorPayload = {
  createdAt: string;
  id: string;
};

export type CursorDecodeErrorFactory = (message?: string) => Error;

const CURSOR_VERSION = "v1";
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function encodeBase64Url(value: string): string {
  return Buffer.from(value, "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function tryDecodeBase64Url(value: string): string | null {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const padding = padded.length % 4 === 0 ? "" : "=".repeat(4 - (padded.length % 4));

  try {
    return Buffer.from(`${padded}${padding}`, "base64").toString("utf8");
  } catch {
    return null;
  }
}

export function encodeCreatedAtIdCursor(
  cursor: CreatedAtIdCursorPayload,
): string {
  return `${CURSOR_VERSION}.${encodeBase64Url(JSON.stringify(cursor))}`;
}

export function decodeCreatedAtIdCursor(
  raw: string,
  createError: CursorDecodeErrorFactory,
): {
  createdAt: Date;
  id: string;
} {
  if (typeof raw !== "string" || raw.trim().length === 0) {
    throw createError();
  }

  const trimmed = raw.trim();
  const separatorIndex = trimmed.indexOf(".");

  if (separatorIndex <= 0) {
    throw createError("Cursor is missing a version prefix");
  }

  const version = trimmed.slice(0, separatorIndex);
  const encoded = trimmed.slice(separatorIndex + 1);

  if (version !== CURSOR_VERSION || encoded.length === 0) {
    throw createError("Cursor version is unsupported");
  }

  const decoded = tryDecodeBase64Url(encoded);

  if (decoded === null) {
    throw createError("Cursor is not valid base64");
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(decoded);
  } catch {
    throw createError("Cursor payload is invalid");
  }

  if (
    parsed === null ||
    typeof parsed !== "object" ||
    Array.isArray(parsed)
  ) {
    throw createError("Cursor shape is invalid");
  }

  const record = parsed as Record<string, unknown>;
  const allowedKeys = new Set(["createdAt", "id"]);

  for (const key of Object.keys(record)) {
    if (!allowedKeys.has(key)) {
      throw createError("Cursor shape is invalid");
    }
  }

  const { createdAt, id } = record;

  if (typeof createdAt !== "string" || createdAt.trim().length === 0) {
    throw createError("Cursor createdAt is invalid");
  }

  const createdAtDate = new Date(createdAt);

  if (Number.isNaN(createdAtDate.getTime())) {
    throw createError("Cursor createdAt is invalid");
  }

  if (typeof id !== "string" || !UUID_PATTERN.test(id)) {
    throw createError("Cursor id is invalid");
  }

  return {
    createdAt: createdAtDate,
    id,
  };
}
