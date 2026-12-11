"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Alert, Button, SelectField, TextField } from "@/components/ui";
import { type ListSponsorsParams, type OrgSummary, type SponsorList, type SponsorStatus } from "@/lib/api";
import { getApi } from "@/lib/api-client";
import { formatDate } from "@/lib/format";
import { useDebouncedValue } from "@/lib/hooks";
import { STATUS_LABEL } from "@/lib/sponsor-labels";
import { SPONSOR_STATUSES } from "@/lib/validation";
import { SponsorAccessGate } from "./access-gate";
import { StatusBadge } from "./status-badge";

const PAGE_SIZE = 25;
const SORTS = {
  "name-asc": { label: "Name (A–Z)", sort: "companyName", order: "asc" },
  "name-desc": { label: "Name (Z–A)", sort: "companyName", order: "desc" },
  updated: { label: "Recently updated", sort: "updatedAt", order: "desc" },
  newest: { label: "Newest first", sort: "createdAt", order: "desc" },
  status: { label: "Status", sort: "status", order: "asc" },
} as const satisfies Record<string, { label: string } & Pick<ListSponsorsParams, "sort" | "order">>;
type SortKey = keyof typeof SORTS;

export function SponsorsList() {
  return <SponsorAccessGate>{(org) => <ListPanel org={org} />}</SponsorAccessGate>;
}

function ListPanel({ org }: { org: OrgSummary }) {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<SponsorStatus | "">("");
  const [sortKey, setSortKey] = useState<SortKey>("name-asc");
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{ key: string; data: SponsorList } | null>(null);
  const [failed, setFailed] = useState(false);

  const dq = useDebouncedValue(q.trim(), 250);
  const { sort, order } = SORTS[sortKey];
  const key = JSON.stringify([dq, status, sortKey, page, attempt]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await getApi().listSponsors(org.id, { q: dq, status: status || undefined, sort, order, page, pageSize: PAGE_SIZE });
        if (!cancelled) {
          setLoaded({ key, data });
          setFailed(false);
        }
      } catch (err) {
        console.error(err);
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [org.id, dq, status, sort, order, page, key]);

  const data = loaded?.data ?? null;
  const busy = !failed && loaded?.key !== key;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const filtering = dq !== "" || status !== "";

  function clearFilters() {
    setQ("");
    setStatus("");
    setPage(1);
  }

  return (
    <div className="max-w-6xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Sponsors</h1>
          <p className="mt-1 text-sm text-muted">Companies that support {org.name}, and who to talk to there.</p>
        </div>
        <Link href="/dashboard/sponsors/new" className="rounded-lg bg-accent px-4 py-2.5 text-sm font-medium text-accent-contrast transition hover:opacity-90">
          New sponsor
        </Link>
      </header>

      <form role="search" onSubmit={(e) => e.preventDefault()} className="grid gap-4 sm:grid-cols-[1fr_11rem_13rem]">
        <TextField id="sponsor-search" type="search" label="Search" placeholder="Company, industry, contact or email" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        <SelectField id="sponsor-status" label="Status" value={status} onChange={(e) => { setStatus(e.target.value as SponsorStatus | ""); setPage(1); }}>
          <option value="">All statuses</option>
          {SPONSOR_STATUSES.map((s) => (
            <option key={s} value={s}>{STATUS_LABEL[s]}</option>
          ))}
        </SelectField>
        <SelectField id="sponsor-sort" label="Sort by" value={sortKey} onChange={(e) => { setSortKey(e.target.value as SortKey); setPage(1); }}>
          {(Object.keys(SORTS) as SortKey[]).map((k) => (
            <option key={k} value={k}>{SORTS[k].label}</option>
          ))}
        </SelectField>
      </form>

      {failed && (
        <div className="space-y-3">
          <Alert>We couldn&apos;t load your sponsors. Check your connection and try again.</Alert>
          <Button variant="secondary" onClick={() => { setFailed(false); setAttempt((a) => a + 1); }}>Try again</Button>
        </div>
      )}

      {!failed && !data && <p className="text-sm text-muted">Loading sponsors…</p>}

      {data && data.total === 0 && !filtering && (
        <div className="rounded-xl border border-dashed border-line p-10 text-center">
          <p className="font-medium">No sponsors yet</p>
          <p className="mt-2 text-sm text-muted">Add your first sponsor to start tracking contacts and agreements.</p>
          <Link href="/dashboard/sponsors/new" className="mt-5 inline-block rounded-lg bg-accent px-4 py-2.5 text-sm font-medium text-accent-contrast hover:opacity-90">
            Add a sponsor
          </Link>
        </div>
      )}

      {data && data.total === 0 && filtering && (
        <div className="rounded-xl border border-dashed border-line p-10 text-center">
          <p className="font-medium">No sponsors match your filters</p>
          <Button variant="secondary" onClick={clearFilters} className="mt-4">Clear filters</Button>
        </div>
      )}

      {data && data.total > 0 && (
        <section aria-busy={busy} className={busy ? "opacity-60 transition-opacity" : "transition-opacity"}>
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Sponsors of {org.name}</caption>
              <thead className="border-b border-line bg-bg2 text-muted">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">Company</th>
                  <th scope="col" className="px-4 py-3 font-medium">Status</th>
                  <th scope="col" className="px-4 py-3 font-medium">Primary contact</th>
                  <th scope="col" className="px-4 py-3 font-medium">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line bg-surface">
                {data.sponsors.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-3">
                      <Link href={`/dashboard/sponsors/${s.id}`} className="font-medium text-accent hover:underline">{s.companyName}</Link>
                      {s.industry && <div className="text-muted">{s.industry}</div>}
                    </td>
                    <td className="px-4 py-3"><StatusBadge status={s.status} /></td>
                    <td className="px-4 py-3">
                      {s.primaryContact ? (
                        <>
                          <div>{s.primaryContact.name}</div>
                          {s.primaryContact.email && <div className="text-muted">{s.primaryContact.email}</div>}
                        </>
                      ) : (
                        <span className="text-muted">{s.contactCount === 0 ? "No contacts" : `${s.contactCount} contacts`}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-muted">{formatDate(s.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <nav aria-label="Pagination" className="mt-4 flex items-center justify-between text-sm">
            <p className="text-muted">
              Page {data.page} of {totalPages} · {data.total} {data.total === 1 ? "sponsor" : "sponsors"}
            </p>
            <div className="flex gap-2">
              <Button variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
              <Button variant="secondary" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
            </div>
          </nav>
        </section>
      )}
    </div>
  );
}
