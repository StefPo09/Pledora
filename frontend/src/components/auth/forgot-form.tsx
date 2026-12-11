"use client";

import { useState, type FormEvent } from "react";
import { Alert, Button, TextField } from "@/components/ui";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { fieldErrors, forgotSchema, type FieldErrors } from "@/lib/validation";

export function ForgotForm() {
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    const parsed = forgotSchema.safeParse({ email: new FormData(e.currentTarget).get("email") });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});

    setLoading(true);
    try {
      const { error } = await getBrowserSupabase().auth.resetPasswordForEmail(parsed.data.email, {
        redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
      });
      if (error?.status === 429) return setFormError("Too many requests. Please wait a moment and try again.");
      // Identical response whether or not the address has an account (no account enumeration).
      setDone(true);
    } catch (err) {
      console.error(err);
      setFormError("This is temporarily unavailable. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (done) {
    return <Alert tone="success">If an account exists for that email, we&apos;ve sent a link to reset your password.</Alert>;
  }
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {formError && <Alert>{formError}</Alert>}
      <TextField id="email" name="email" type="email" label="Email" autoComplete="email" error={errors.email} required />
      <Button type="submit" loading={loading} className="w-full">
        Send reset link
      </Button>
    </form>
  );
}
