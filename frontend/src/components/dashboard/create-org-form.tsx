"use client";

import { useState, type FormEvent } from "react";
import { Alert, Button, TextField } from "@/components/ui";
import { describeApiError } from "@/lib/api";
import { getApi } from "@/lib/api-client";
import { fieldErrors, organizationNameSchema, type FieldErrors } from "@/lib/validation";
import { useSession } from "./session-provider";

export function CreateOrgForm({ onCreated }: { onCreated: () => void }) {
  const { reload, selectOrg } = useSession();
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    const parsed = organizationNameSchema.safeParse({ name: new FormData(e.currentTarget).get("name") });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});

    setLoading(true);
    try {
      const org = await getApi().createOrganization(parsed.data.name);
      await reload();
      selectOrg(org.id);
      onCreated();
    } catch (err) {
      setFormError(describeApiError(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="max-w-md space-y-4">
      {formError && <Alert>{formError}</Alert>}
      <TextField id="name" name="name" label="Organization name" placeholder="e.g. Robotics Club" autoComplete="organization" error={errors.name} required />
      <Button type="submit" loading={loading}>
        Create organization
      </Button>
    </form>
  );
}
