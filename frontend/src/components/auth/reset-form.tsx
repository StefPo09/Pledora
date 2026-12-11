"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Alert, Button, TextField } from "@/components/ui";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { fieldErrors, resetSchema, type FieldErrors } from "@/lib/validation";

export function ResetForm() {
  const router = useRouter();
  // The recovery link signs the user in via /auth/callback; without that session there is nothing to reset.
  const [hasSession, setHasSession] = useState<boolean | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data } = await getBrowserSupabase().auth.getSession();
        if (!cancelled) setHasSession(!!data.session);
      } catch {
        if (!cancelled) setHasSession(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    const form = new FormData(e.currentTarget);
    const parsed = resetSchema.safeParse({ password: form.get("password"), confirm: form.get("confirm") });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});

    setLoading(true);
    try {
      const { error } = await getBrowserSupabase().auth.updateUser({ password: parsed.data.password });
      if (error) {
        setFormError(error.code === "weak_password" || error.code === "same_password" ? error.message : "We couldn't update your password. Please request a new link.");
        return;
      }
      router.replace("/dashboard");
      router.refresh();
    } catch (err) {
      console.error(err);
      setFormError("This is temporarily unavailable. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (hasSession === null) return <p className="text-sm text-muted">Checking your link…</p>;
  if (!hasSession) {
    return (
      <Alert tone="info">
        This reset link is invalid or has expired.{" "}
        <Link href="/forgot-password" className="font-medium text-accent underline">
          Request a new one
        </Link>
        .
      </Alert>
    );
  }
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {formError && <Alert>{formError}</Alert>}
      <TextField id="password" name="password" type="password" label="New password" autoComplete="new-password" hint="At least 8 characters." error={errors.password} required />
      <TextField id="confirm" name="confirm" type="password" label="Confirm new password" autoComplete="new-password" error={errors.confirm} required />
      <Button type="submit" loading={loading} className="w-full">
        Update password
      </Button>
    </form>
  );
}
