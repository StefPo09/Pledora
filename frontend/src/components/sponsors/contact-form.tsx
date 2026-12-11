"use client";

import { useState, type FormEvent } from "react";
import { Alert, Button, TextField } from "@/components/ui";
import { describeApiError, type Contact, type ContactInput } from "@/lib/api";
import { contactFormSchema, fieldErrors, type FieldErrors } from "@/lib/validation";

export function ContactForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: Partial<Contact>;
  submitLabel: string;
  onSubmit: (values: ContactInput) => Promise<void>;
  onCancel: () => void;
}) {
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const idp = initial?.id ?? "new";

  async function handle(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    const f = new FormData(e.currentTarget);
    const get = (k: string) => f.get(k) ?? "";
    const parsed = contactFormSchema.safeParse({ name: get("name"), role: get("role"), email: get("email"), phone: get("phone"), isPrimary: f.get("isPrimary") === "on" });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    setLoading(true);
    try {
      await onSubmit(parsed.data);
    } catch (err) {
      setFormError(describeApiError(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handle} noValidate className="space-y-4 rounded-xl border border-line bg-bg2 p-4">
      {formError && <Alert>{formError}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField id={`c-name-${idp}`} name="name" label="Name" autoComplete="off" defaultValue={initial?.name ?? ""} error={errors.name} required />
        <TextField id={`c-role-${idp}`} name="role" label="Role or title" autoComplete="off" defaultValue={initial?.role ?? ""} error={errors.role} />
        <TextField id={`c-email-${idp}`} name="email" type="email" label="Email" autoComplete="off" defaultValue={initial?.email ?? ""} error={errors.email} />
        <TextField id={`c-phone-${idp}`} name="phone" type="tel" label="Phone" autoComplete="off" defaultValue={initial?.phone ?? ""} error={errors.phone} />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="isPrimary" defaultChecked={initial?.isPrimary ?? false} className="size-4 accent-[var(--accent)]" />
        Primary contact
      </label>
      <div className="flex gap-3">
        <Button type="submit" loading={loading}>{submitLabel}</Button>
        <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}
