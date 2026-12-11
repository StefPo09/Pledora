import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";
import { privacySections } from "@/components/legal/privacy-content";
import { LEGAL } from "@/content/legal";

export const metadata: Metadata = { title: "Privacy Policy", description: "How Pledora processes personal data." };

export default function PrivacyPage() {
  return <LegalPage title="Privacy Policy" legal={LEGAL} sections={privacySections(LEGAL)} other={{ href: "/terms", label: "Terms of Service" }} />;
}
