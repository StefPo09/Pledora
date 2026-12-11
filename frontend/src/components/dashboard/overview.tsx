"use client";

import { useRouter } from "next/navigation";
import { CreateOrgForm } from "./create-org-form";
import { useSession } from "./session-provider";

const ROLE_PHRASE = { OWNER: "an owner", ADMIN: "an administrator", MEMBER: "a member" } as const;

export function Overview() {
  const router = useRouter();
  const { currentOrg } = useSession();

  if (!currentOrg) {
    return (
      <div className="max-w-xl">
        <h1 className="text-2xl font-semibold tracking-tight">Welcome to Pledora</h1>
        <p className="mb-6 mt-2 text-muted">Create your first organization to get started. You&apos;ll be its owner.</p>
        <CreateOrgForm onCreated={() => router.refresh()} />
      </div>
    );
  }

  return (
    <div className="max-w-3xl">
      <h1 className="text-2xl font-semibold tracking-tight">{currentOrg.name}</h1>
      <p className="mt-1 text-sm text-muted">You are {ROLE_PHRASE[currentOrg.role]} of this organization.</p>
      <div className="mt-8 rounded-xl border border-dashed border-line p-8 text-center">
        <p className="font-medium">Nothing to show yet</p>
        <p className="mt-2 text-sm text-muted">
          Sponsors, agreements, deliverables and reports will appear here as those parts of Pledora are added. Real numbers
          only: this page never shows placeholder statistics.
        </p>
      </div>
    </div>
  );
}
