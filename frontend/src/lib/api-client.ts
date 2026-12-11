import { createApiClient, type ApiClient } from "./api";
import { getPublicEnv } from "./env";
import { getBrowserSupabase } from "./supabase/browser";

let api: ApiClient | null = null;

/** Browser API client: attaches the current Supabase access token to every request. */
export function getApi(): ApiClient {
  if (!api) {
    api = createApiClient({
      baseUrl: getPublicEnv().apiUrl,
      getToken: async () => (await getBrowserSupabase().auth.getSession()).data.session?.access_token ?? null,
    });
  }
  return api;
}
