export type ThemePreference = "light" | "dark" | "system";

export const THEME_KEY = "pledora:theme";
export const THEMES: readonly ThemePreference[] = ["light", "dark", "system"];

/** Anything other than an explicit light/dark choice means "follow the system". */
export function parseTheme(raw: unknown): ThemePreference {
  return raw === "light" || raw === "dark" ? raw : "system";
}

/** "system" removes the attribute so the prefers-color-scheme media query decides. */
export function applyTheme(pref: ThemePreference, root: HTMLElement = document.documentElement): void {
  if (pref === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", pref);
}

export function readTheme(storage: Pick<Storage, "getItem">): ThemePreference {
  try {
    return parseTheme(storage.getItem(THEME_KEY));
  } catch {
    return "system";
  }
}

export function writeTheme(storage: Pick<Storage, "setItem" | "removeItem">, pref: ThemePreference): void {
  try {
    if (pref === "system") storage.removeItem(THEME_KEY);
    else storage.setItem(THEME_KEY, pref);
  } catch {
    /* private mode: the choice just isn't remembered */
  }
}

/**
 * Inline script run before first paint (see layout.tsx) so the page never flashes the wrong theme.
 * It mirrors readTheme/applyTheme and must never throw. Only the two literal values are ever applied, so stored
 * garbage cannot reach the DOM. NOTE: a strict Content-Security-Policy will need a nonce or hash for this script.
 */
export const themeInitScript = `(function(){try{var t=localStorage.getItem(${JSON.stringify(THEME_KEY)});if(t==="light"||t==="dark"){document.documentElement.setAttribute("data-theme",t);}}catch(e){}})();`;

// --- external store for React (useSyncExternalStore) ---------------------------------------------------------
const listeners = new Set<() => void>();

export function subscribeTheme(callback: () => void): () => void {
  listeners.add(callback);
  // Keeps several open tabs in sync.
  const onStorage = (e: StorageEvent) => {
    if (e.key === THEME_KEY || e.key === null) {
      applyTheme(readTheme(localStorage));
      callback();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("storage", onStorage);
  };
}

export function getThemeSnapshot(): ThemePreference {
  return readTheme(localStorage);
}

export function getServerThemeSnapshot(): ThemePreference {
  return "system";
}

export function setTheme(pref: ThemePreference): void {
  writeTheme(localStorage, pref);
  applyTheme(pref);
  for (const l of listeners) l();
}
