import type { Metadata } from "next";
import { SponsorDetailView } from "@/components/sponsors/sponsor-detail";

export const metadata: Metadata = { title: "Sponsor" };

export default function SponsorPage() {
  return <SponsorDetailView />;
}
