"use client";

import { useState, type FormEvent } from "react";
import { Alert, Button, SelectField, TextAreaField, TextField } from "@/components/ui";
import { describeApiError, type SponsorInput } from "@/lib/api";
import { STATUS_LABEL } from "@/lib/sponsor-labels";
import { fieldErrors, SPONSOR_STATUSES, sponsorFormSchema, type FieldErrors } from "@/lib/validation";

export function SponsorForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: Partial<SponsorInput>;
  submitLabel: string;
  onSubmit: (values: SponsorInput) => Promise<void>;
  onCancel?: () => void;
}) {
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handle(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    const f = new FormData(e.currentTarget);
    const get = (k: string) => f.get(k) ?? "";
    const parsed = sponsorFormSchema.safeParse({
      companyName: get("companyName"), status: get("status"), industry: get("industry"), website: get("website"), email: get("email"),
      phone: get("phone"), address: get("address"), description: get("description"), internalNotes: get("internalNotes"),
    });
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
    <form onSubmit={handle} noValidate className="space-y-4">
      {formError && <Alert>{formError}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField id="companyName" name="companyName" label="Company name" defaultValue={initial?.companyName ?? ""} error={errors.companyName} required />
        <SelectField id="status" name="status" label="Status" defaultValue={initial?.status ?? "PROSPECT"} error={errors.status}>
          {SPONSOR_STATUSES.map((s) => (
            <option key={s} value={s}>{STATUS_LABEL[s]}</option>
          ))}
        </SelectField>
        <TextField id="industry" name="industry" label="Industry" defaultValue={initial?.industry ?? ""} error={errors.industry} />
        <TextField id="website" name="website" type="url" label="Website" placeholder="https://" defaultValue={initial?.website ?? ""} error={errors.website} />
        <TextField id="email" name="email" type="email" label="General email" autoComplete="off" defaultValue={initial?.email ?? ""} error={errors.email} />
        <TextField id="phone" name="phone" type="tel" label="Phone" autoComplete="off" defaultValue={initial?.phone ?? ""} error={errors.phone} />
      </div>
      <TextField id="address" name="address" label="Address" autoComplete="off" defaultValue={initial?.address ?? ""} error={errors.address} />
      <TextAreaField id="description" name="description" label="Description" defaultValue={initial?.description ?? ""} error={errors.description} />
      <TextAreaField id="internalNotes" name="internalNotes" label="Internal notes (visible only to your team)" defaultValue={initial?.internalNotes ?? ""} error={errors.internalNotes} />
      <div className="flex gap-3">
        <Button type="submit" loading={loading}>{submitLabel}</Button>
        {onCancel && <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>}
      </div>
    </form>
  );
}
