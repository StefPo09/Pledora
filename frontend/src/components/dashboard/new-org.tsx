"use client";

import { useRouter } from "next/navigation";
import { CreateOrgForm } from "./create-org-form";

export function NewOrg() {
  const router = useRouter();
  return (
    <div className="max-w-xl">
      <h1 className="text-2xl font-semibold tracking-tight">New organization</h1>
      <p className="mb-6 mt-2 text-muted">You&apos;ll be the owner and can invite others later.</p>
      <CreateOrgForm onCreated={() => router.push("/dashboard")} />
    </div>
  );
}
