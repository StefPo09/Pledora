import { vi } from "vitest";
import type { Contact, Invitation, ListSponsorsParams, Member, MeResponse, OrgSummary, Role, SponsorDetail, SponsorList, SponsorSummary } from "@/lib/api";

export const ORG_ID = "00000000-0000-4000-8000-0000000000a1";

export const org = (role: Role, extra: Partial<OrgSummary> = {}): OrgSummary => ({
  id: ORG_ID, name: "Robotics Club", slug: "robotics-club-abc123", description: null, website: null, role, ...extra,
});

export const me = (role: Role, orgs: OrgSummary[] = [org(role)]): MeResponse => ({ id: "me", email: "me@example.com", organizations: orgs });

export const member = (userId: string, email: string, role: Role, name: string | null = null): Member => ({
  userId, email, name, role, joinedAt: "2026-03-05T10:00:00Z",
});

export const invitation = (id: string, email: string, role: "ADMIN" | "MEMBER" = "MEMBER"): Invitation => ({
  id, email, role, createdAt: "2026-12-10T10:00:00Z", expiresAt: "2026-12-17T10:00:00Z",
});

export const sponsorSummary = (id: string, companyName: string, extra: Partial<SponsorSummary> = {}): SponsorSummary => ({
  id, companyName, industry: null, website: null, email: null, status: "PROSPECT", contactCount: 0, primaryContact: null,
  updatedAt: "2026-12-01T09:00:00Z", ...extra,
});

export const contact = (id: string, name: string, extra: Partial<Contact> = {}): Contact => ({
  id, sponsorId: "sp1", name, role: null, email: null, phone: null, isPrimary: false, createdAt: "2026-12-01T09:00:00Z", ...extra,
});

export const sponsorDetail = (extra: Partial<SponsorDetail> = {}): SponsorDetail => ({
  id: "sp1", companyName: "Acme SRL", industry: "Retail", website: "https://acme.example", description: "Local retailer", email: "info@acme.example",
  phone: "+40 700 000 000", address: "1 Main St", internalNotes: "Met at the spring fair", status: "ACTIVE",
  createdAt: "2026-11-01T09:00:00Z", updatedAt: "2026-12-01T09:00:00Z",
  contacts: [contact("c1", "Maria Pop", { role: "Marketing", email: "maria@acme.example", isPrimary: true }), contact("c2", "Ion Vasile")],
  ...extra,
});

export const sponsorList = (sponsors: SponsorSummary[], extra: Partial<SponsorList> = {}): SponsorList => ({
  sponsors, total: sponsors.length, page: 1, pageSize: 25, ...extra,
});

/** A fresh set of mocked API methods; tests override per scenario. */
export function makeApi(
  role: Role,
  opts: { members?: Member[]; invitations?: Invitation[]; orgs?: OrgSummary[]; sponsors?: SponsorSummary[]; sponsor?: SponsorDetail } = {},
) {
  const members = opts.members ?? [
    member("me", "me@example.com", role),
    member("u2", "ana@example.com", "MEMBER", "Ana Pop"),
    member("u3", "bob@example.com", "ADMIN"),
  ];
  return {
    me: vi.fn(async () => me(role, opts.orgs)),
    listMembers: vi.fn(async () => ({ members })),
    listInvitations: vi.fn(async () => ({ invitations: opts.invitations ?? [] })),
    changeRole: vi.fn(async (_o: string, userId: string, r: Role) => ({ ...members.find((m) => m.userId === userId)!, role: r })),
    removeMember: vi.fn(async () => undefined),
    createInvitation: vi.fn(async (_o: string, i: { email: string; role: "ADMIN" | "MEMBER" }) => ({
      invitation: invitation("new1", i.email, i.role), emailSent: true,
    })),
    revokeInvitation: vi.fn(async () => undefined),
    updateOrganization: vi.fn(async () => ({ id: ORG_ID, name: "x", slug: "x", description: null, website: null })),
    listSponsors: vi.fn<(orgId: string, params?: ListSponsorsParams) => Promise<SponsorList>>(async () => sponsorList(opts.sponsors ?? [])),
    createSponsor: vi.fn(async () => sponsorDetail({ id: "new1" })),
    getSponsor: vi.fn(async () => opts.sponsor ?? sponsorDetail()),
    updateSponsor: vi.fn(async () => sponsorDetail()),
    deleteSponsor: vi.fn(async () => undefined),
    sponsorActivity: vi.fn(async () => ({ activity: [{ id: "a1", action: "sponsor.created", actorEmail: "me@example.com", createdAt: "2026-11-01T09:00:00Z" }] })),
    addContact: vi.fn(async () => contact("c9", "New Person")),
    updateContact: vi.fn(async () => contact("c1", "Maria Pop")),
    deleteContact: vi.fn(async () => undefined),
    createOrganization: vi.fn(),
    getOrganization: vi.fn(),
    acceptInvitation: vi.fn(),
  };
}
