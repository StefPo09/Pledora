import type { Metadata } from "next";
import { ResetForm } from "@/components/auth/reset-form";
import { AuthCard } from "@/components/ui";

export const metadata: Metadata = { title: "Choose a new password" };

export default function ResetPasswordPage() {
  return (
    <AuthCard title="Choose a new password">
      <ResetForm />
    </AuthCard>
  );
}
