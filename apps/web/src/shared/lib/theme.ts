export type ThemePreference = "dark" | "light" | "system";

const THEME_CLASS = {
  dark: "dark",
  light: "light",
} as const;

const STORAGE_KEY = "brainz.theme";

function isThemePreference(value: unknown): value is ThemePreference {
  return value === "dark" || value === "light" || value === "system";
}

/**
 * UI preference only — never used for authentication storage.
 */
export function readStoredThemePreference(): ThemePreference | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return null;
    }

    return isThemePreference(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function persistThemePreference(preference: ThemePreference): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, preference);
  } catch {
    // Ignore quota / private-mode failures.
  }
}

/**
 * Applies a theme preference to the document root.
 * Dark is the product default.
 */
export function applyThemePreference(preference: ThemePreference): void {
  const root = document.documentElement;

  root.classList.remove(THEME_CLASS.dark, THEME_CLASS.light);
  root.dataset.theme = preference;

  if (preference === "system") {
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    root.classList.add(prefersDark ? THEME_CLASS.dark : THEME_CLASS.light);
    return;
  }

  root.classList.add(THEME_CLASS[preference]);
}

export function getThemePreference(): ThemePreference {
  const stored = readStoredThemePreference();
  if (stored) {
    return stored;
  }

  const value = document.documentElement.dataset.theme;
  if (isThemePreference(value)) {
    return value;
  }

  return "dark";
}

export function initializeThemeFromStorage(): void {
  const preference = readStoredThemePreference() ?? "dark";
  applyThemePreference(preference);
}
