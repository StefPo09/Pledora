import type { Metadata } from "next";
import { SponsorsList } from "@/components/sponsors/sponsors-list";

export const metadata: Metadata = { title: "Sponsors" };

export default function SponsorsPage() {
  return <SponsorsList />;
}
