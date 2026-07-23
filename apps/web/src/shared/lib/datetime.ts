/**
 * Locale-aware date/time helpers. Keep formatting out of JSX.
 */

function toDate(value: string | Date | null | undefined): Date | null {
  if (!value) {
    return null;
  }

  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDateTime(
  value: string | Date | null | undefined,
  locale = typeof navigator !== "undefined" ? navigator.language : "en",
): string {
  const date = toDate(value);
  if (!date) {
    return "Unknown time";
  }

  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

/**
 * Relative label for recent operational lists, with absolute value for titles.
 */
export function formatRelativeTime(
  value: string | Date | null | undefined,
  now = Date.now(),
  locale = typeof navigator !== "undefined" ? navigator.language : "en",
): { label: string; absolute: string } {
  const date = toDate(value);
  if (!date) {
    return { label: "Unknown time", absolute: "Unknown time" };
  }

  const absolute = formatDateTime(date, locale);
  const deltaSeconds = Math.round((date.getTime() - now) / 1000);
  const absSeconds = Math.abs(deltaSeconds);

  const formatter = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });

  if (absSeconds < 60) {
    return { label: formatter.format(deltaSeconds, "second"), absolute };
  }

  const deltaMinutes = Math.round(deltaSeconds / 60);
  if (Math.abs(deltaMinutes) < 60) {
    return { label: formatter.format(deltaMinutes, "minute"), absolute };
  }

  const deltaHours = Math.round(deltaMinutes / 60);
  if (Math.abs(deltaHours) < 48) {
    return { label: formatter.format(deltaHours, "hour"), absolute };
  }

  const deltaDays = Math.round(deltaHours / 24);
  if (Math.abs(deltaDays) < 14) {
    return { label: formatter.format(deltaDays, "day"), absolute };
  }

  return { label: absolute, absolute };
}
