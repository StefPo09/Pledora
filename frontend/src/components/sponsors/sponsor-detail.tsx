"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ConfirmAction } from "@/components/confirm-action";
import { Alert, Button } from "@/components/ui";
import { ApiError, describeApiError, type ActivityEntry, type Contact, type ContactInput, type OrgSummary, type SponsorDetail, type SponsorInput } from "@/lib/api";
import { getApi } from "@/lib/api-client";
import { formatDate, formatDateTime } from "@/lib/format";
import { describeActivity } from "@/lib/sponsor-labels";
import { safeHttpUrl } from "@/lib/url";
import { SponsorAccessGate } from "./access-gate";
import { ContactForm } from "./contact-form";
import { SponsorForm } from "./sponsor-form";
import { StatusBadge } from "./status-badge";

export function SponsorDetailView() {
  const { sponsorId } = useParams<{ sponsorId: string }>();
  return <SponsorAccessGate>{(org) => <DetailPanel key={sponsorId} org={org} sponsorId={sponsorId} />}</SponsorAccessGate>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-muted">{label}</dt>
      <dd className="mt-0.5 whitespace-pre-line">{children}</dd>
    </div>
  );
}

function DetailPanel({ org, sponsorId }: { org: OrgSummary; sponsorId: string }) {
  const router = useRouter();
  const [sponsor, setSponsor] = useState<SponsorDetail | null>(null);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  const [editing, setEditing] = useState(false);
  const [addingContact, setAddingContact] = useState(false);
  const [editingContactId, setEditingContactId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const api = getApi();
        const [s, a] = await Promise.all([api.getSponsor(org.id, sponsorId), api.sponsorActivity(org.id, sponsorId)]);
        if (cancelled) return;
        setSponsor(s);
        setActivity(a.activity);
        setState("ready");
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 404) setState("missing");
        else {
          console.error(err);
          setState("error");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [org.id, sponsorId, attempt]);

  const refresh = () => setAttempt((a) => a + 1);

  async function run(action: () => Promise<void>) {
    setActionError(null);
    try {
      await action();
    } catch (err) {
      setActionError(describeApiError(err));
    }
  }

  if (state === "loading") return <p className="text-sm text-muted">Loading sponsor…</p>;
  if (state === "missing") {
    return (
      <div className="max-w-xl space-y-3">
        <Alert tone="info">We couldn&apos;t find that sponsor. It may have been deleted.</Alert>
        <Link href="/dashboard/sponsors" className="text-sm text-accent hover:underline">Back to sponsors</Link>
      </div>
    );
  }
  if (state === "error" || !sponsor) {
    return (
      <div className="max-w-xl space-y-3">
        <Alert>We couldn&apos;t load this sponsor. Check your connection and try again.</Alert>
        <Button variant="secondary" onClick={() => { setState("loading"); refresh(); }}>Try again</Button>
      </div>
    );
  }

  const site = safeHttpUrl(sponsor.website);
  const saveSponsor = async (values: SponsorInput) => {
    await getApi().updateSponsor(org.id, sponsor.id, values);
    setEditing(false);
    refresh();
  };
  const remove = () =>
    run(async () => {
      await getApi().deleteSponsor(org.id, sponsor.id);
      router.push("/dashboard/sponsors");
    });
  const addContact = async (v: ContactInput) => {
    await getApi().addContact(org.id, sponsor.id, v);
    setAddingContact(false);
    refresh();
  };
  const saveContact = (c: Contact) => async (v: ContactInput) => {
    await getApi().updateContact(org.id, sponsor.id, c.id, v);
    setEditingContactId(null);
    refresh();
  };
  const makePrimary = (c: Contact) =>
    run(async () => {
      await getApi().updateContact(org.id, sponsor.id, c.id, { isPrimary: true });
      refresh();
    });
  const removeContact = (c: Contact) =>
    run(async () => {
      await getApi().deleteContact(org.id, sponsor.id, c.id);
      refresh();
    });

  return (
    <div className="max-w-4xl space-y-10">
      <div>
        <Link href="/dashboard/sponsors" className="text-sm text-accent hover:underline">← All sponsors</Link>
        <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{sponsor.companyName}</h1>
            <div className="mt-2 flex items-center gap-3 text-sm">
              <StatusBadge status={sponsor.status} />
              {sponsor.industry && <span className="text-muted">{sponsor.industry}</span>}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {!editing && <Button variant="secondary" onClick={() => setEditing(true)}>Edit details</Button>}
            <ConfirmAction label={`Delete ${sponsor.companyName}`} visibleLabel="Delete sponsor" confirmLabel="Yes, delete" onConfirm={remove} />
          </div>
        </div>
      </div>

      {actionError && <Alert>{actionError}</Alert>}

      <section aria-labelledby="details-heading">
        <h2 id="details-heading" className="mb-3 text-lg font-medium">Details</h2>
        {editing ? (
          <SponsorForm initial={sponsor} submitLabel="Save changes" onSubmit={saveSponsor} onCancel={() => setEditing(false)} />
        ) : (
          <dl className="grid gap-4 text-sm sm:grid-cols-2">
            <Field label="Website">{site ? <a href={site} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">{sponsor.website}</a> : "—"}</Field>
            <Field label="General email">{sponsor.email ? <a href={`mailto:${sponsor.email}`} className="text-accent hover:underline">{sponsor.email}</a> : "—"}</Field>
            <Field label="Phone">{sponsor.phone ?? "—"}</Field>
            <Field label="Address">{sponsor.address ?? "—"}</Field>
            <div className="sm:col-span-2"><Field label="Description">{sponsor.description ?? "—"}</Field></div>
            <div className="sm:col-span-2"><Field label="Internal notes (visible only to your team)">{sponsor.internalNotes ?? "—"}</Field></div>
            <Field label="Added">{formatDate(sponsor.createdAt)}</Field>
          </dl>
        )}
      </section>

      <section aria-labelledby="contacts-heading">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="contacts-heading" className="text-lg font-medium">Contacts ({sponsor.contacts.length})</h2>
          {!addingContact && <Button variant="secondary" onClick={() => setAddingContact(true)}>Add contact</Button>}
        </div>
        {addingContact && (
          <div className="mb-4">
            <ContactForm submitLabel="Add contact" onSubmit={addContact} onCancel={() => setAddingContact(false)} />
          </div>
        )}
        {sponsor.contacts.length === 0 && !addingContact ? (
          <p className="text-sm text-muted">No contacts yet. Add the people you work with at {sponsor.companyName}.</p>
        ) : (
          <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
            {sponsor.contacts.map((c) => (
              <li key={c.id} className="px-4 py-3 text-sm">
                {editingContactId === c.id ? (
                  <ContactForm initial={c} submitLabel="Save contact" onSubmit={saveContact(c)} onCancel={() => setEditingContactId(null)} />
                ) : (
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="font-medium">
                        {c.name}
                        {c.isPrimary && <span className="ml-2 rounded-full border border-accent/40 bg-accent/10 px-2 py-0.5 text-xs font-normal text-accent">Primary</span>}
                      </div>
                      {c.role && <div className="text-muted">{c.role}</div>}
                      <div className="mt-1 space-x-3 text-muted">
                        {c.email && <a href={`mailto:${c.email}`} className="hover:underline">{c.email}</a>}
                        {c.phone && <span>{c.phone}</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      {!c.isPrimary && (
                        <button type="button" aria-label={`Make ${c.name} the primary contact`} onClick={() => void makePrimary(c)} className="rounded-md px-2 py-1 text-accent hover:bg-bg2">
                          Make primary
                        </button>
                      )}
                      <button type="button" aria-label={`Edit ${c.name}`} onClick={() => setEditingContactId(c.id)} className="rounded-md px-2 py-1 hover:bg-bg2">Edit</button>
                      <ConfirmAction label={`Remove contact ${c.name}`} visibleLabel="Remove" confirmLabel="Yes, remove" onConfirm={() => removeContact(c)} />
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="activity-heading">
        <h2 id="activity-heading" className="mb-3 text-lg font-medium">Activity</h2>
        {activity.length === 0 ? (
          <p className="text-sm text-muted">No activity recorded.</p>
        ) : (
          <ol className="space-y-2 text-sm">
            {activity.map((a) => (
              <li key={a.id} className="flex flex-wrap justify-between gap-2 rounded-lg border border-line bg-surface px-4 py-2.5">
                <span>{describeActivity(a.action)}{a.actorEmail ? <span className="text-muted"> · {a.actorEmail}</span> : null}</span>
                <time dateTime={a.createdAt} className="text-muted">{formatDateTime(a.createdAt)}</time>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
