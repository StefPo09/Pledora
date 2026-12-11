export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export interface OrgSummary {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  website: string | null;
  role: "OWNER" | "ADMIN" | "MEMBER";
}

export type Role = OrgSummary["role"];
export type InviteRole = Exclude<Role, "OWNER">;

export interface Member {
  userId: string;
  email: string;
  name: string | null;
  role: Role;
  joinedAt: string;
}

export interface Invitation {
  id: string;
  email: string;
  role: InviteRole;
  expiresAt: string;
  createdAt: string;
}

export interface OrgPatch {
  name?: string;
  description?: string | null;
  website?: string | null;
}

export type SponsorStatus = "PROSPECT" | "ACTIVE" | "PAUSED" | "FORMER";
export type SponsorSort = "companyName" | "status" | "createdAt" | "updatedAt";

export interface SponsorSummary {
  id: string;
  companyName: string;
  industry: string | null;
  website: string | null;
  email: string | null;
  status: SponsorStatus;
  contactCount: number;
  primaryContact: { name: string; email: string | null } | null;
  updatedAt: string;
}

export interface Contact {
  id: string;
  sponsorId: string;
  name: string;
  role: string | null;
  email: string | null;
  phone: string | null;
  isPrimary: boolean;
  createdAt: string;
}

export interface SponsorInput {
  companyName: string;
  status: SponsorStatus;
  industry: string | null;
  website: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  description: string | null;
  internalNotes: string | null;
}

export interface SponsorDetail extends SponsorInput {
  id: string;
  createdAt: string;
  updatedAt: string;
  contacts: Contact[];
}

export interface ContactInput {
  name: string;
  role: string | null;
  email: string | null;
  phone: string | null;
  isPrimary: boolean;
}

export interface ListSponsorsParams {
  q?: string;
  status?: SponsorStatus;
  sort?: SponsorSort;
  order?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export interface SponsorList {
  sponsors: SponsorSummary[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ActivityEntry {
  id: string;
  action: string;
  actorEmail: string | null;
  createdAt: string;
}

export interface MeResponse {
  id: string;
  email: string;
  organizations: OrgSummary[];
}

const MESSAGES: Record<string, string> = {
  unauthorized: "Your session has expired. Please sign in again.",
  forbidden: "You don't have permission to do that.",
  not_found: "We couldn't find that.",
  validation_error: "Some of the information isn't valid.",
  last_owner: "An organization must keep at least one owner.",
  already_member: "That person is already a member of this organization.",
  plan_limit: "Your plan's limit has been reached.",
  duplicate_sponsor: "A sponsor with this name already exists.",
  sponsor_has_agreements: "This sponsor has agreements, so it can't be deleted.",
  invalid_invitation: "This invitation is invalid or has expired.",
  invitation_email_mismatch: "This invitation was sent to a different email address.",
};

/** User-facing text for any error from the API client. Never exposes internals. */
export function describeApiError(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 429) return "Too many requests. Please wait a moment and try again.";
    return MESSAGES[err.code] ?? "Something went wrong. Please try again.";
  }
  return "Something went wrong. Please try again.";
}

export interface ApiClientOptions {
  baseUrl: string;
  getToken: () => Promise<string | null>;
  fetchImpl?: typeof fetch;
}

export function createApiClient(opts: ApiClientOptions) {
  const doFetch = opts.fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args));

  async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const token = await opts.getToken();
    if (!token) throw new ApiError(401, "unauthorized", "Not signed in");

    let res: Response;
    try {
      res = await doFetch(`${opts.baseUrl}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw new ApiError(0, "network_error", "Network error");
    }

    if (res.status === 204) return undefined as T;
    let json: unknown = null;
    try {
      json = await res.json();
    } catch {
      /* non-JSON body */
    }
    if (!res.ok) {
      const code = typeof (json as { error?: unknown })?.error === "string" ? (json as { error: string }).error : "request_error";
      throw new ApiError(res.status, code, `Request failed (${res.status})`);
    }
    return json as T;
  }

  return {
    me: () => request<MeResponse>("GET", "/v1/me"),
    createOrganization: (name: string) => request<OrgSummary>("POST", "/v1/organizations", { name }),
    getOrganization: (orgId: string) => request<OrgSummary>("GET", `/v1/organizations/${encodeURIComponent(orgId)}`),
    updateOrganization: (orgId: string, patch: OrgPatch) =>
      request<Omit<OrgSummary, "role">>("PATCH", `/v1/organizations/${encodeURIComponent(orgId)}`, patch),
    listMembers: (orgId: string) =>
      request<{ members: Member[] }>("GET", `/v1/organizations/${encodeURIComponent(orgId)}/members`),
    changeRole: (orgId: string, userId: string, role: Role) =>
      request<Member>("PATCH", `/v1/organizations/${encodeURIComponent(orgId)}/members/${encodeURIComponent(userId)}`, { role }),
    removeMember: (orgId: string, userId: string) =>
      request<void>("DELETE", `/v1/organizations/${encodeURIComponent(orgId)}/members/${encodeURIComponent(userId)}`),
    listInvitations: (orgId: string) =>
      request<{ invitations: Invitation[] }>("GET", `/v1/organizations/${encodeURIComponent(orgId)}/invitations`),
    createInvitation: (orgId: string, input: { email: string; role: InviteRole }) =>
      request<{ invitation: Invitation; emailSent: boolean }>("POST", `/v1/organizations/${encodeURIComponent(orgId)}/invitations`, input),
    revokeInvitation: (orgId: string, invitationId: string) =>
      request<void>("DELETE", `/v1/organizations/${encodeURIComponent(orgId)}/invitations/${encodeURIComponent(invitationId)}`),
    listSponsors: (orgId: string, params: ListSponsorsParams = {}) => {
      const qs = new URLSearchParams();
      for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") qs.set(k, String(v));
      const suffix = qs.size > 0 ? `?${qs.toString()}` : "";
      return request<SponsorList>("GET", `/v1/organizations/${encodeURIComponent(orgId)}/sponsors${suffix}`);
    },
    createSponsor: (orgId: string, input: SponsorInput) =>
      request<SponsorDetail>("POST", `/v1/organizations/${encodeURIComponent(orgId)}/sponsors`, input),
    getSponsor: (orgId: string, sponsorId: string) =>
      request<SponsorDetail>("GET", `/v1/organizations/${encodeURIComponent(orgId)}/sponsors/${encodeURIComponent(sponsorId)}`),
    updateSponsor: (orgId: string, sponsorId: string, patch: Partial<SponsorInput>) =>
      request<SponsorDetail>("PATCH", `/v1/organizations/${encodeURIComponent(orgId)}/sponsors/${encodeURIComponent(sponsorId)}`, patch),
    deleteSponsor: (orgId: string, sponsorId: string) =>
      request<void>("DELETE", `/v1/organizations/${encodeURIComponent(orgId)}/sponsors/${encodeURIComponent(sponsorId)}`),
    sponsorActivity: (orgId: string, sponsorId: string) =>
      request<{ activity: ActivityEntry[] }>("GET", `/v1/organizations/${encodeURIComponent(orgId)}/sponsors/${encodeURIComponent(sponsorId)}/activity`),
    addContact: (orgId: string, sponsorId: string, input: ContactInput) =>
      request<Contact>("POST", `/v1/organizations/${encodeURIComponent(orgId)}/sponsors/${encodeURIComponent(sponsorId)}/contacts`, input),
    updateContact: (orgId: string, sponsorId: string, contactId: string, patch: Partial<ContactInput>) =>
      request<Contact>("PATCH", `/v1/organizations/${encodeURIComponent(orgId)}/sponsors/${encodeURIComponent(sponsorId)}/contacts/${encodeURIComponent(contactId)}`, patch),
    deleteContact: (orgId: string, sponsorId: string, contactId: string) =>
      request<void>("DELETE", `/v1/organizations/${encodeURIComponent(orgId)}/sponsors/${encodeURIComponent(sponsorId)}/contacts/${encodeURIComponent(contactId)}`),
    acceptInvitation: (token: string) =>
      request<{ organizationId: string; role: OrgSummary["role"] }>("POST", "/v1/invitations/accept", { token }),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
