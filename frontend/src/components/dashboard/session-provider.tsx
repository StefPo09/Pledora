"use client";

import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { ApiError, type MeResponse, type OrgSummary } from "@/lib/api";
import { getApi } from "@/lib/api-client";
import { getBrowserSupabase } from "@/lib/supabase/browser";

const ORG_KEY = "pledora:current-org";

type State =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; me: MeResponse };

interface SessionValue {
  state: State;
  /** Organization the UI is focused on. A UI preference only: the server re-checks membership on every call. */
  currentOrg: OrgSummary | null;
  selectOrg: (id: string) => void;
  reload: () => Promise<MeResponse | null>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<SessionValue | null>(null);

export function useSession(): SessionValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSession must be used inside <SessionProvider>");
  return v;
}

function readStoredOrg(): string | null {
  try {
    return localStorage.getItem(ORG_KEY);
  } catch {
    return null;
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [state, setState] = useState<State>({ status: "loading" });
  const [orgId, setOrgId] = useState<string | null>(null);

  const signOut = useCallback(async () => {
    try {
      await getBrowserSupabase().auth.signOut();
    } finally {
      router.replace("/login");
      router.refresh();
    }
  }, [router]);

  const reload = useCallback(async (): Promise<MeResponse | null> => {
    try {
      const me = await getApi().me();
      setState({ status: "ready", me });
      return me;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await getBrowserSupabase().auth.signOut().catch(() => undefined);
        router.replace(`/login?next=${encodeURIComponent(pathname)}`);
      } else {
        setState({ status: "error" });
      }
      return null;
    }
  }, [router, pathname]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const stored = readStoredOrg();
      const me = await reload();
      if (!cancelled && me) setOrgId(stored);
    })();
    return () => {
      cancelled = true;
    };
    // Load once on mount; `reload` is stable enough for that purpose.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectOrg = useCallback((id: string) => {
    setOrgId(id);
    try {
      localStorage.setItem(ORG_KEY, id);
    } catch {
      /* private mode: preference just isn't remembered */
    }
  }, []);

  const value = useMemo<SessionValue>(() => {
    const orgs = state.status === "ready" ? state.me.organizations : [];
    const currentOrg = orgs.find((o) => o.id === orgId) ?? orgs[0] ?? null;
    return { state, currentOrg, selectOrg, reload, signOut };
  }, [state, orgId, selectOrg, reload, signOut]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
