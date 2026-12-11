import type { Metadata } from "next";
import { NewOrg } from "@/components/dashboard/new-org";

export const metadata: Metadata = { title: "New organization" };

export default function NewOrganizationPage() {
  return <NewOrg />;
}
