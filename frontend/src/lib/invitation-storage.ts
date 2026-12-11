/**
 * The invitation link carries its token in the URL fragment (never sent to servers). If the invitee must sign in or
 * verify their email first, we keep the token briefly in localStorage so the flow survives a redirect or a new tab.
 * It is removed as soon as it is used, and expires after 1 hour regardless.
 */
const KEY = "pledora:pending-invitation";
const TTL_MS = 60 * 60 * 1000;
const TOKEN_RE = /^[A-Za-z0-9_-]{20,200}$/;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function isValidInvitationToken(token: string | null | undefined): token is string {
  return !!token && TOKEN_RE.test(token);
}

export function savePendingInvitation(storage: StorageLike, token: string, now = Date.now()): boolean {
  if (!isValidInvitationToken(token)) return false;
  try {
    storage.setItem(KEY, JSON.stringify({ token, savedAt: now }));
    return true;
  } catch {
    return false;
  }
}

export function loadPendingInvitation(storage: StorageLike, now = Date.now()): string | null {
  try {
    const raw = storage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { token?: unknown; savedAt?: unknown };
    if (typeof parsed.token !== "string" || typeof parsed.savedAt !== "number") throw new Error("bad shape");
    if (now - parsed.savedAt > TTL_MS || !isValidInvitationToken(parsed.token)) throw new Error("expired or invalid");
    return parsed.token;
  } catch {
    clearPendingInvitation(storage);
    return null;
  }
}

export function clearPendingInvitation(storage: StorageLike): void {
  try {
    storage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/** Reads `#token=...` from a URL hash. */
export function tokenFromHash(hash: string): string | null {
  const token = new URLSearchParams(hash.replace(/^#/, "")).get("token");
  return isValidInvitationToken(token) ? token : null;
}
