import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getPublicEnv } from "../env";

let client: SupabaseClient | null = null;

/** Browser-side Supabase client (singleton). Uses the public anon key only. */
export function getBrowserSupabase(): SupabaseClient {
  if (!client) {
    const { supabaseUrl, supabaseAnonKey } = getPublicEnv();
    client = createBrowserClient(supabaseUrl, supabaseAnonKey);
  }
  return client;
}
