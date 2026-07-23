export const MIN_PASSWORD_LENGTH = 10;
export const MAX_PASSWORD_BYTES = 1_024;
export const MIN_DISPLAY_NAME_LENGTH = 1;
export const MAX_DISPLAY_NAME_LENGTH = 120;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function assertPasswordConstraints(password: string): void {
  if (typeof password !== "string") {
    throw new Error("Password must be a string");
  }

  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(
      `Password must be at least ${MIN_PASSWORD_LENGTH} characters`,
    );
  }

  if (Buffer.byteLength(password, "utf8") > MAX_PASSWORD_BYTES) {
    throw new Error(
      `Password must be at most ${MAX_PASSWORD_BYTES} bytes`,
    );
  }
}

export function normalizeDisplayName(displayName: string): string {
  return displayName.trim();
}
