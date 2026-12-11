import type { Metadata } from "next";
import { NewSponsor } from "@/components/sponsors/new-sponsor";

export const metadata: Metadata = { title: "New sponsor" };

export default function NewSponsorPage() {
  return <NewSponsor />;
}
