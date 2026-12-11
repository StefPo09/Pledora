"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { getApi } from "@/lib/api-client";
import type { SponsorInput } from "@/lib/api";
import { SponsorAccessGate } from "./access-gate";
import { SponsorForm } from "./sponsor-form";

export function NewSponsor() {
  const router = useRouter();
  return (
    <SponsorAccessGate>
      {(org) => (
        <div className="max-w-3xl">
          <Link href="/dashboard/sponsors" className="text-sm text-accent hover:underline">← All sponsors</Link>
          <h1 className="mb-6 mt-3 text-2xl font-semibold tracking-tight">New sponsor</h1>
          <SponsorForm
            submitLabel="Create sponsor"
            onCancel={() => router.push("/dashboard/sponsors")}
            onSubmit={async (values: SponsorInput) => {
              const created = await getApi().createSponsor(org.id, values);
              router.push(`/dashboard/sponsors/${created.id}`);
            }}
          />
        </div>
      )}
    </SponsorAccessGate>
  );
}
