import type { Metadata } from "next";
import { AcceptInvitation } from "@/components/auth/accept-invitation";
import { AuthCard } from "@/components/ui";

export const metadata: Metadata = { title: "Accept invitation", robots: { index: false } };

export default function AcceptInvitationPage() {
  return (
    <AuthCard title="Join an organization">
      <AcceptInvitation />
    </AuthCard>
  );
}
