export const SPONSOR_STATUSES = ["PROSPECT", "ACTIVE", "PAUSED", "FORMER"] as const;
export type SponsorStatus = (typeof SPONSOR_STATUSES)[number];

export const SORT_FIELDS = ["companyName", "status", "createdAt", "updatedAt"] as const;
export type SortField = (typeof SORT_FIELDS)[number];

export interface SponsorFields {
  companyName: string;
  industry: string | null;
  website: string | null;
  description: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  internalNotes: string | null;
  status: SponsorStatus;
}

export interface ContactFields {
  name: string;
  role: string | null;
  email: string | null;
  phone: string | null;
  isPrimary: boolean;
}

export interface ContactView extends ContactFields {
  id: string;
  sponsorId: string;
  createdAt: Date;
}

export interface SponsorSummary {
  id: string;
  companyName: string;
  industry: string | null;
  website: string | null;
  email: string | null;
  status: SponsorStatus;
  contactCount: number;
  primaryContact: { name: string; email: string | null } | null;
  updatedAt: Date;
}

export interface SponsorDetail extends SponsorFields {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  contacts: ContactView[];
}

export interface ListQuery {
  q?: string;
  status?: SponsorStatus;
  sort: SortField;
  order: "asc" | "desc";
  page: number;
  pageSize: number;
}

export interface ActivityView {
  id: string;
  action: string;
  actorEmail: string | null;
  createdAt: Date;
}

/**
 * Data access for the sponsor CRM. EVERY method is scoped by `orgId` AND the row id, so an id belonging to
 * another organization can never match (it behaves exactly like a missing row).
 * Audit entries record WHAT happened and which fields changed, never the values (no personal data in logs).
 */
export interface SponsorStore {
  list(orgId: string, query: ListQuery): Promise<{ items: SponsorSummary[]; total: number }>;
  count(orgId: string): Promise<number>;
  get(orgId: string, sponsorId: string): Promise<SponsorDetail | null>;
  /** @throws DuplicateSponsorError */
  create(orgId: string, actorId: string, data: SponsorFields): Promise<SponsorDetail>;
  /** @throws NotFoundError, DuplicateSponsorError */
  update(orgId: string, actorId: string, sponsorId: string, patch: Partial<SponsorFields>): Promise<SponsorDetail>;
  /** @throws NotFoundError, SponsorHasAgreementsError */
  delete(orgId: string, actorId: string, sponsorId: string): Promise<void>;
  /** The first contact of a sponsor becomes primary automatically. Setting isPrimary unsets any other primary. @throws NotFoundError */
  addContact(orgId: string, actorId: string, sponsorId: string, data: ContactFields): Promise<ContactView>;
  /** @throws NotFoundError */
  updateContact(orgId: string, actorId: string, sponsorId: string, contactId: string, patch: Partial<ContactFields>): Promise<ContactView>;
  /** @throws NotFoundError */
  deleteContact(orgId: string, actorId: string, sponsorId: string, contactId: string): Promise<void>;
  /** @throws NotFoundError if the sponsor is not in this organization. */
  activity(orgId: string, sponsorId: string, limit: number): Promise<ActivityView[]>;
}
