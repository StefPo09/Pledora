"use client";

import { useState, type FormEvent } from "react";
import { Alert, Button, TextAreaField, TextField } from "@/components/ui";
import { describeApiError } from "@/lib/api";
import { getApi } from "@/lib/api-client";
import { canEditOrganization, ROLE_LABEL } from "@/lib/permissions";
import { fieldErrors, orgSettingsSchema, type FieldErrors } from "@/lib/validation";
import { useSession } from "./session-provider";

export function SettingsForm() {
  const { currentOrg, reload } = useSession();
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(false);

  if (!currentOrg) return <p className="text-sm text-muted">Create an organization first.</p>;
  const org = currentOrg;
  const editable = canEditOrganization(org.role);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    setSaved(false);
    const form = new FormData(e.currentTarget);
    const parsed = orgSettingsSchema.safeParse({
      name: form.get("name"),
      description: form.get("description") ?? "",
      website: form.get("website") ?? "",
    });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});

    setLoading(true);
    try {
      await getApi().updateOrganization(org.id, parsed.data);
      await reload();
      setSaved(true);
    } catch (err) {
      setFormError(describeApiError(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-xl">
      <h1 className="text-2xl font-semibold tracking-tight">Organization settings</h1>
      <p className="mb-6 mt-1 text-sm text-muted">Your role: {ROLE_LABEL[org.role]}.</p>

      {editable ? (
        // key resets the uncontrolled fields when the user switches organization.
        <form key={org.id} onSubmit={onSubmit} noValidate className="space-y-4">
          {formError && <Alert>{formError}</Alert>}
          {saved && <Alert tone="success">Settings saved.</Alert>}
          <TextField id="name" name="name" label="Name" defaultValue={org.name} error={errors.name} required />
          <TextAreaField id="description" name="description" label="Description" defaultValue={org.description ?? ""} error={errors.description} />
          <TextField id="website" name="website" type="url" label="Website" placeholder="https://" defaultValue={org.website ?? ""} error={errors.website} />
          <Button type="submit" loading={loading}>Save changes</Button>
        </form>
      ) : (
        <div className="space-y-4">
          <Alert tone="info">Only owners can change these settings.</Alert>
          <dl className="space-y-3 text-sm">
            <div><dt className="text-muted">Name</dt><dd className="font-medium">{org.name}</dd></div>
            <div><dt className="text-muted">Description</dt><dd>{org.description ?? "—"}</dd></div>
            <div><dt className="text-muted">Website</dt><dd>{org.website ?? "—"}</dd></div>
          </dl>
        </div>
      )}
    </div>
  );
}
