/**
 * Public (browser-visible) configuration. Reads are written out literally so Next can inline them at build time.
 * Throws a readable error at use time (not import time) so the marketing site still builds without them.
 */
export function getPublicEnv() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const apiUrl = process.env.NEXT_PUBLIC_API_URL;
  const missing = [
    !supabaseUrl && "NEXT_PUBLIC_SUPABASE_URL",
    !supabaseAnonKey && "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    !apiUrl && "NEXT_PUBLIC_API_URL",
  ].filter(Boolean);
  if (missing.length > 0 || !supabaseUrl || !supabaseAnonKey || !apiUrl) {
    throw new Error(`Missing environment variables: ${missing.join(", ")} (see frontend/.env.example)`);
  }
  return { supabaseUrl, supabaseAnonKey, apiUrl: apiUrl.replace(/\/+$/, "") };
}
