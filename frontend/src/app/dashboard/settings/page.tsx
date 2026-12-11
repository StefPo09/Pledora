import type { Metadata } from "next";
import { SettingsForm } from "@/components/dashboard/settings-form";

export const metadata: Metadata = { title: "Organization settings" };

export default function SettingsPage() {
  return <SettingsForm />;
}
