"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Alert, Button, TextField } from "@/components/ui";
import { safeNextPath } from "@/lib/redirect";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { fieldErrors, loginSchema, type FieldErrors } from "@/lib/validation";

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNextPath(params.get("next"));
  const linkProblem = params.get("error") === "link";

  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [unverified, setUnverified] = useState<string | null>(null);
  const [resent, setResent] = useState(false);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    setUnverified(null);
    const form = new FormData(e.currentTarget);
    const parsed = loginSchema.safeParse({ email: form.get("email"), password: form.get("password") });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});

    setLoading(true);
    try {
      const { error } = await getBrowserSupabase().auth.signInWithPassword(parsed.data);
      if (error) {
        if (error.code === "email_not_confirmed") setUnverified(parsed.data.email);
        // Same message for wrong password and unknown email: don't reveal which accounts exist.
        else setFormError(error.status === 429 ? "Too many attempts. Please wait a moment and try again." : "Invalid email or password.");
        return;
      }
      router.replace(next);
      router.refresh();
    } catch (err) {
      console.error(err);
      setFormError("Sign-in is temporarily unavailable. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function resend() {
    if (!unverified) return;
    try {
      await getBrowserSupabase().auth.resend({ type: "signup", email: unverified });
      setResent(true);
    } catch (err) {
      console.error(err);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {linkProblem && <Alert tone="info">That link is invalid or has expired. If you just verified your email, you can sign in now.</Alert>}
      {formError && <Alert>{formError}</Alert>}
      {unverified && (
        <Alert tone="info">
          Please verify your email before signing in. We sent a link to {unverified}.{" "}
          {resent ? (
            "A new link is on its way."
          ) : (
            <button type="button" onClick={resend} className="font-medium text-accent underline">
              Resend the email
            </button>
          )}
        </Alert>
      )}
      <TextField id="email" name="email" type="email" label="Email" autoComplete="email" error={errors.email} required />
      <TextField id="password" name="password" type="password" label="Password" autoComplete="current-password" error={errors.password} required />
      <div className="text-right text-sm">
        <Link href="/forgot-password" className="text-accent hover:underline">
          Forgot your password?
        </Link>
      </div>
      <Button type="submit" loading={loading} className="w-full">
        Sign in
      </Button>
    </form>
  );
}
