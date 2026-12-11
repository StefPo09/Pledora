import { safeNextPath } from "./redirect";

export type AccessDecision = { action: "next" } | { action: "redirect"; to: string };

const PROTECTED = /^\/dashboard(\/|$)/;
const GUEST_ONLY = new Set(["/login", "/register"]);

/**
 * Optimistic, UX-level routing rule used by proxy.ts. This is NOT the security boundary: every API call is
 * authorized by the backend. It only keeps signed-out users out of the app shell and signed-in users off the
 * login/register screens.
 */
export function decideAccess(pathname: string, search: string, isAuthenticated: boolean): AccessDecision {
  if (PROTECTED.test(pathname) && !isAuthenticated) {
    const next = safeNextPath(pathname + search, "/dashboard");
    return { action: "redirect", to: `/login?next=${encodeURIComponent(next)}` };
  }
  if (GUEST_ONLY.has(pathname) && isAuthenticated) return { action: "redirect", to: "/dashboard" };
  return { action: "next" };
}
