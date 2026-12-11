"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Alert, Button, TextField } from "@/components/ui";
import { safeNextPath } from "@/lib/redirect";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { fieldErrors, registerSchema, type FieldErrors } from "@/lib/validation";

export function RegisterForm() {
  const router = useRouter();
  const next = safeNextPath(useSearchParams().get("next"));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    const form = new FormData(e.currentTarget);
    const parsed = registerSchema.safeParse({
      email: form.get("email"),
      password: form.get("password"),
      confirm: form.get("confirm"),
    });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});

    setLoading(true);
    try {
      const { data, error } = await getBrowserSupabase().auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
      });
      if (error) {
        setFormError(
          error.code === "weak_password"
            ? error.message
            : error.status === 429
              ? "Too many attempts. Please wait a moment and try again."
              : "We couldn't create your account. Please try again.",
        );
        return;
      }
      // With email confirmation off a session exists immediately; otherwise the user must verify first.
      // The same "check your email" screen is shown for new and existing addresses (no account enumeration).
      if (data.session) {
        router.replace(next);
        router.refresh();
      } else {
        setSentTo(parsed.data.email);
      }
    } catch (err) {
      console.error(err);
      setFormError("Sign-up is temporarily unavailable. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (sentTo) {
    return (
      <Alert tone="success">
        Check your inbox. If {sentTo} can be registered, we&apos;ve sent a link to verify your email and finish creating your account.
      </Alert>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {formError && <Alert>{formError}</Alert>}
      <TextField id="email" name="email" type="email" label="Email" autoComplete="email" error={errors.email} required />
      <TextField id="password" name="password" type="password" label="Password" autoComplete="new-password" hint="At least 8 characters." error={errors.password} required />
      <TextField id="confirm" name="confirm" type="password" label="Confirm password" autoComplete="new-password" error={errors.confirm} required />
      <p className="text-xs text-muted">
        By creating an account you agree to the <Link href="/terms" className="text-accent hover:underline">Terms of Service</Link> and acknowledge
        the <Link href="/privacy" className="text-accent hover:underline">Privacy Policy</Link>.
      </p>
      <Button type="submit" loading={loading} className="w-full">
        Create account
      </Button>
    </form>
  );
}
