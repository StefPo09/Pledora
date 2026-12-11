import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";
import { termsSections } from "@/components/legal/terms-content";
import { LEGAL } from "@/content/legal";

export const metadata: Metadata = { title: "Terms of Service", description: "The terms for using Pledora." };

export default function TermsPage() {
  return <LegalPage title="Terms of Service" legal={LEGAL} sections={termsSections(LEGAL)} other={{ href: "/privacy", label: "Privacy Policy" }} />;
}
