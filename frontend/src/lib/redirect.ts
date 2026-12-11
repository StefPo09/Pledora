/**
 * Sanitizes a post-login redirect target ("?next=..."). Only same-origin absolute paths are allowed.
 * Rejects scheme-relative ("//evil.com"), backslash tricks ("/\evil.com"), full URLs, and any
 * whitespace/control character (browsers strip tabs and newlines inside URLs, so "/\t/evil.com"
 * would otherwise become "//evil.com").
 */
export function safeNextPath(raw: string | null | undefined, fallback = "/dashboard"): string {
  if (!raw || raw.length > 2048) return fallback;
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return fallback;
  if (/[\u0000-\u0020\u007f\\]/.test(raw)) return fallback;
  try {
    const url = new URL(raw, "http://placeholder.invalid");
    if (url.origin !== "http://placeholder.invalid") return fallback;
  } catch {
    return fallback;
  }
  return raw;
}
