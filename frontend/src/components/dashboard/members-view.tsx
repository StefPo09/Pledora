"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { ConfirmAction } from "@/components/confirm-action";
import { Alert, Button, SelectField, TextField } from "@/components/ui";
import { describeApiError, type Invitation, type Member, type OrgSummary, type Role } from "@/lib/api";
import { getApi } from "@/lib/api-client";
import { formatDate } from "@/lib/format";
import { canManageMembers, ROLE_LABEL } from "@/lib/permissions";
import { fieldErrors, inviteSchema, type FieldErrors } from "@/lib/validation";
import { useSession } from "./session-provider";

export function MembersView() {
  const { currentOrg } = useSession();
  if (!currentOrg) return <p className="text-sm text-muted">Create an organization first to manage its members.</p>;
  // key: switching organization remounts the panel, so no stale members/invitations/errors can leak across tenants.
  return <MembersPanel key={currentOrg.id} org={currentOrg} />;
}

function MembersPanel({ org }: { org: OrgSummary }) {
  const router = useRouter();
  const { state, reload, selectOrg } = useSession();
  const myId = state.status === "ready" ? state.me.id : "";
  const orgId = org.id;
  const manage = canManageMembers(org.role);

  const [members, setMembers] = useState<Member[] | null>(null);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "info"; text: string } | null>(null);

  const [inviteErrors, setInviteErrors] = useState<FieldErrors>({});
  const [inviting, setInviting] = useState(false);

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const api = getApi();
        // Only owners may list invitations (the API would answer 403 for everyone else).
        const [m, i] = await Promise.all([
          api.listMembers(orgId),
          manage ? api.listInvitations(orgId) : Promise.resolve({ invitations: [] as Invitation[] }),
        ]);
        if (cancelled) return;
        setMembers(m.members);
        setInvitations(i.invitations);
      } catch (err) {
        console.error(err);
        if (!cancelled) setLoadFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [orgId, manage, attempt]);

  async function run(action: () => Promise<void>) {
    setActionError(null);
    try {
      await action();
    } catch (err) {
      setActionError(describeApiError(err));
    }
  }

  const changeRole = (m: Member, role: Role) =>
    run(async () => {
      if (role === m.role) return;
      const updated = await getApi().changeRole(orgId, m.userId, role);
      setMembers((list) => list?.map((x) => (x.userId === m.userId ? { ...x, role: updated.role } : x)) ?? null);
    });

  const removeMember = (m: Member) =>
    run(async () => {
      await getApi().removeMember(orgId, m.userId);
      setMembers((list) => list?.filter((x) => x.userId !== m.userId) ?? null);
    });

  const leave = () =>
    run(async () => {
      await getApi().removeMember(orgId, myId);
      const me = await reload();
      const next = me?.organizations[0];
      if (next) selectOrg(next.id);
      router.replace("/dashboard");
    });

  async function sendInvitation(email: string, role: "ADMIN" | "MEMBER") {
    const res = await getApi().createInvitation(orgId, { email, role });
    setInvitations((list) => [res.invitation, ...list.filter((i) => i.email !== res.invitation.email)]);
    setNotice(
      res.emailSent
        ? { tone: "success", text: `Invitation sent to ${res.invitation.email}.` }
        : { tone: "info", text: `The invitation for ${res.invitation.email} was created, but the email could not be sent. Use Resend to try again.` },
    );
  }

  async function onInvite(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setActionError(null);
    setNotice(null);
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    const parsed = inviteSchema.safeParse({ email: form.get("email"), role: form.get("role") });
    if (!parsed.success) return setInviteErrors(fieldErrors(parsed.error));
    setInviteErrors({});
    setInviting(true);
    try {
      await sendInvitation(parsed.data.email, parsed.data.role);
      formEl.reset();
    } catch (err) {
      setActionError(describeApiError(err));
    } finally {
      setInviting(false);
    }
  }

  const revoke = (inv: Invitation) =>
    run(async () => {
      await getApi().revokeInvitation(orgId, inv.id);
      setInvitations((list) => list.filter((i) => i.id !== inv.id));
    });

  return (
    <div className="max-w-4xl space-y-10">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Members</h1>
        <p className="mt-1 text-sm text-muted">People in {org.name} and what they can do.</p>
      </header>

      {actionError && <Alert>{actionError}</Alert>}
      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
      {loadFailed && (
        <div className="space-y-3">
          <Alert>We couldn&apos;t load the members. Check your connection and try again.</Alert>
          <Button variant="secondary" onClick={() => { setLoadFailed(false); setAttempt((a) => a + 1); }}>Try again</Button>
        </div>
      )}

      {!loadFailed && members === null && <p className="text-sm text-muted">Loading members…</p>}

      {members && (
        <section aria-labelledby="members-heading">
          <h2 id="members-heading" className="mb-3 text-lg font-medium">
            {members.length} {members.length === 1 ? "member" : "members"}
          </h2>
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Members of {org.name}</caption>
              <thead className="border-b border-line bg-bg2 text-muted">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">Member</th>
                  <th scope="col" className="px-4 py-3 font-medium">Role</th>
                  <th scope="col" className="px-4 py-3 font-medium">Joined</th>
                  <th scope="col" className="px-4 py-3 font-medium"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line bg-surface">
                {members.map((m) => {
                  const isMe = m.userId === myId;
                  return (
                    <tr key={m.userId}>
                      <td className="px-4 py-3">
                        <div className="font-medium">
                          {m.name ?? m.email}
                          {isMe && <span className="ml-2 rounded-full bg-bg2 px-2 py-0.5 text-xs font-normal text-muted">You</span>}
                        </div>
                        {m.name && <div className="text-muted">{m.email}</div>}
                      </td>
                      <td className="px-4 py-3">
                        {manage ? (
                          <select
                            aria-label={`Role for ${m.email}`}
                            value={m.role}
                            onChange={(e) => void changeRole(m, e.target.value as Role)}
                            className="rounded-lg border border-line bg-bg px-2 py-1.5 text-sm outline-none focus:border-accent"
                          >
                            <option value="OWNER">{ROLE_LABEL.OWNER}</option>
                            <option value="ADMIN">{ROLE_LABEL.ADMIN}</option>
                            <option value="MEMBER">{ROLE_LABEL.MEMBER}</option>
                          </select>
                        ) : (
                          ROLE_LABEL[m.role]
                        )}
                      </td>
                      <td className="px-4 py-3 text-muted">{formatDate(m.joinedAt)}</td>
                      <td className="px-4 py-3 text-right">
                        {isMe ? (
                          <ConfirmAction label="Leave this organization" visibleLabel="Leave" confirmLabel="Yes, leave" onConfirm={leave} />
                        ) : manage ? (
                          <ConfirmAction label={`Remove ${m.email}`} visibleLabel="Remove" confirmLabel="Yes, remove" onConfirm={() => removeMember(m)} />
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {manage && !loadFailed && (
        <>
          <section aria-labelledby="invite-heading">
            <h2 id="invite-heading" className="mb-3 text-lg font-medium">Invite someone</h2>
            <form onSubmit={onInvite} noValidate className="grid max-w-2xl gap-4 sm:grid-cols-[1fr_12rem_auto] sm:items-start">
              <TextField id="invite-email" name="email" type="email" label="Email" autoComplete="off" error={inviteErrors.email} required />
              <SelectField id="invite-role" name="role" label="Role" defaultValue="MEMBER" error={inviteErrors.role}>
                <option value="MEMBER">{ROLE_LABEL.MEMBER}</option>
                <option value="ADMIN">{ROLE_LABEL.ADMIN}</option>
              </SelectField>
              <Button type="submit" loading={inviting} className="sm:mt-[1.65rem]">Send invitation</Button>
            </form>
            <p className="mt-2 text-sm text-muted">
              They&apos;ll get a link that works once and expires in 7 days. To make someone an owner, invite them and then change their role.
            </p>
          </section>

          <section aria-labelledby="pending-heading">
            <h2 id="pending-heading" className="mb-3 text-lg font-medium">Pending invitations</h2>
            {invitations.length === 0 ? (
              <p className="text-sm text-muted">No pending invitations.</p>
            ) : (
              <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
                {invitations.map((inv) => (
                  <li key={inv.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                    <div>
                      <div className="font-medium">{inv.email}</div>
                      <div className="text-muted">{ROLE_LABEL[inv.role]} · expires {formatDate(inv.expiresAt)}</div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Resend invitation to ${inv.email}`}
                        onClick={() => void run(() => sendInvitation(inv.email, inv.role))}
                        className="rounded-md px-2 py-1 text-sm text-accent hover:bg-bg2"
                      >
                        Resend
                      </button>
                      <ConfirmAction label={`Revoke invitation for ${inv.email}`} visibleLabel="Revoke" confirmLabel="Yes, revoke" onConfirm={() => revoke(inv)} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
