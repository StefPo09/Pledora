"use client";

import type { ReactNode } from "react";
import { Alert } from "@/components/ui";
import { useSession } from "@/components/dashboard/session-provider";
import type { OrgSummary } from "@/lib/api";
import { canManageSponsors } from "@/lib/permissions";

/** Renders children only for owners/administrators of the current organization (the API enforces this too). */
export function SponsorAccessGate({ children }: { children: (org: OrgSummary) => ReactNode }) {
  const { currentOrg } = useSession();
  if (!currentOrg) return <p className="text-sm text-muted">Create an organization first to manage sponsors.</p>;
  if (!canManageSponsors(currentOrg.role)) {
    return (
      <div className="max-w-xl space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Sponsors</h1>
        <Alert tone="info">Only owners and administrators can view and manage sponsors. Ask an owner if you need access.</Alert>
      </div>
    );
  }
  // key: switching organization remounts everything below, so no sponsor data can carry over between tenants.
  return <div key={currentOrg.id}>{children(currentOrg)}</div>;
}
