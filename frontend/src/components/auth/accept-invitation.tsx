"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Alert, Button } from "@/components/ui";
import { ApiError, describeApiError } from "@/lib/api";
import { getApi } from "@/lib/api-client";
import {
  clearPendingInvitation, loadPendingInvitation, savePendingInvitation, tokenFromHash,
} from "@/lib/invitation-storage";
import { getBrowserSupabase } from "@/lib/supabase/browser";

type View =
  | { kind: "checking" }
  | { kind: "missing" }
  | { kind: "signin" }
  | { kind: "accepting" }
  | { kind: "error"; message: string; mismatch: boolean };

export function AcceptInvitation() {
  const router = useRouter();
  const [view, setView] = useState<View>({ kind: "checking" });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // 1. Take the token from the URL fragment, keep it briefly in storage, and remove it from the address bar.
      const fromHash = tokenFromHash(window.location.hash);
      if (fromHash) {
        savePendingInvitation(localStorage, fromHash);
        window.history.replaceState(null, "", window.location.pathname);
      }
      const token = loadPendingInvitation(localStorage);
      if (!token) return void (!cancelled && setView({ kind: "missing" }));

      // 2. Must be signed in (the invitation is bound to the signed-in account's email).
      let signedIn = false;
      try {
        signedIn = !!(await getBrowserSupabase().auth.getSession()).data.session;
      } catch {
        signedIn = false;
      }
      if (cancelled) return;
      if (!signedIn) return setView({ kind: "signin" });

      // 3. Accept. The server decides; the client only relays the result.
      setView({ kind: "accepting" });
      try {
        const res = await getApi().acceptInvitation(token);
        clearPendingInvitation(localStorage);
        try {
          localStorage.setItem("pledora:current-org", res.organizationId);
        } catch {
          /* ignore */
        }
        if (!cancelled) router.replace("/dashboard");
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) return setView({ kind: "signin" });
        const mismatch = err instanceof ApiError && err.code === "invitation_email_mismatch";
        // A used/expired/revoked token can never work again; a wrong-account attempt can (with the right account).
        if (!mismatch && err instanceof ApiError && err.code === "invalid_invitation") clearPendingInvitation(localStorage);
        setView({ kind: "error", message: describeApiError(err), mismatch });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  async function switchAccount() {
    await getBrowserSupabase().auth.signOut().catch(() => undefined);
    router.replace("/login?next=%2Finvitations%2Faccept");
    router.refresh();
  }

  switch (view.kind) {
    case "checking":
    case "accepting":
      return <p className="text-sm text-muted">{view.kind === "checking" ? "Checking your invitation…" : "Joining the organization…"}</p>;
    case "missing":
      return <Alert tone="info">This invitation link is missing or has expired. Ask the organization owner to send you a new one.</Alert>;
    case "signin": {
      const next = encodeURIComponent("/invitations/accept");
      return (
        <div className="space-y-3">
          <Alert tone="info">Sign in, or create an account, using the email address the invitation was sent to.</Alert>
          <div className="flex gap-3">
            <Link href={`/login?next=${next}`} className="flex-1 rounded-lg bg-accent px-4 py-2.5 text-center text-sm font-medium text-accent-contrast hover:opacity-90">
              Sign in
            </Link>
            <Link href={`/register?next=${next}`} className="flex-1 rounded-lg border border-line px-4 py-2.5 text-center text-sm font-medium hover:bg-bg2">
              Create account
            </Link>
          </div>
        </div>
      );
    }
    case "error":
      return (
        <div className="space-y-3">
          <Alert>{view.message}</Alert>
          {view.mismatch && (
            <Button variant="secondary" onClick={switchAccount} className="w-full">
              Sign in with a different account
            </Button>
          )}
          <Link href="/dashboard" className="block text-center text-sm text-accent hover:underline">
            Go to my dashboard
          </Link>
        </div>
      );
  }
}
