import { randomUUID } from "node:crypto";
import { DuplicateSponsorError, NotFoundError, SponsorHasAgreementsError } from "../../src/errors.js";
import { SPONSOR_STATUSES } from "../../src/sponsors/store.js";
import type {
  ActivityView, ContactFields, ContactView, ListQuery, SponsorDetail, SponsorFields, SponsorStore, SponsorSummary,
} from "../../src/sponsors/store.js";
import type { MemoryOrgStore } from "./memory-store.js";

interface SRow extends SponsorFields { id: string; orgId: string; createdAt: Date; updatedAt: Date }
interface CRow extends ContactFields { id: string; orgId: string; sponsorId: string; createdAt: Date }
interface ARow { id: string; orgId: string; actorId: string; action: string; entityId: string; createdAt: Date }

let tick = 0;
const now = () => new Date(Date.UTC(2026, 0, 1) + ++tick * 1000); // strictly increasing, deterministic

/** In-memory SponsorStore mirroring PrismaSponsorStore (see tests/support/sponsor-contract.ts). */
export class MemorySponsorStore implements SponsorStore {
  sponsors: SRow[] = [];
  contacts: CRow[] = [];
  log: ARow[] = [];
  /** Sponsor ids that have agreements (the real DB enforces this with a foreign key). */
  withAgreements = new Set<string>();
  constructor(private readonly orgs: MemoryOrgStore) {}

  private view(c: CRow): ContactView {
    return { id: c.id, sponsorId: c.sponsorId, name: c.name, role: c.role, email: c.email, phone: c.phone, isPrimary: c.isPrimary, createdAt: c.createdAt };
  }
  private contactsOf(orgId: string, sponsorId: string): ContactView[] {
    return this.contacts
      .filter((c) => c.orgId === orgId && c.sponsorId === sponsorId)
      .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.createdAt.getTime() - b.createdAt.getTime())
      .map((c) => this.view(c));
  }
  private detail(s: SRow): SponsorDetail {
    return {
      id: s.id, companyName: s.companyName, industry: s.industry, website: s.website, description: s.description, email: s.email,
      phone: s.phone, address: s.address, internalNotes: s.internalNotes, status: s.status, createdAt: s.createdAt, updatedAt: s.updatedAt,
      contacts: this.contactsOf(s.orgId, s.id),
    };
  }
  private record(orgId: string, actorId: string, action: string, entityId: string) {
    this.log.push({ id: randomUUID(), orgId, actorId, action, entityId, createdAt: now() });
  }
  private mine(orgId: string, id: string) {
    return this.sponsors.find((s) => s.id === id && s.orgId === orgId);
  }
  private nameTaken(orgId: string, name: string, exceptId?: string) {
    return this.sponsors.some((s) => s.orgId === orgId && s.id !== exceptId && s.companyName.toLowerCase() === name.toLowerCase());
  }

  async list(orgId: string, q: ListQuery) {
    const needle = q.q?.toLowerCase();
    const has = (v: string | null) => !!v && !!needle && v.toLowerCase().includes(needle);
    let rows = this.sponsors.filter((s) => s.orgId === orgId && (!q.status || s.status === q.status));
    if (needle) {
      rows = rows.filter(
        (s) => has(s.companyName) || has(s.industry) || has(s.email) ||
          this.contacts.some((c) => c.sponsorId === s.id && (has(c.name) || has(c.email))),
      );
    }
    const dir = q.order === "asc" ? 1 : -1;
    const key = (s: SRow): number | string => {
      if (q.sort === "status") return SPONSOR_STATUSES.indexOf(s.status); // Postgres orders enums by definition, not alphabetically
      const v = s[q.sort];
      return v instanceof Date ? v.getTime() : v.toLowerCase();
    };
    rows.sort((a, b) => {
      const ka = key(a), kb = key(b);
      const cmp = ka < kb ? -1 : ka > kb ? 1 : 0;
      return cmp * dir || a.id.localeCompare(b.id);
    });
    const page = rows.slice((q.page - 1) * q.pageSize, q.page * q.pageSize);
    const items: SponsorSummary[] = page.map((s) => {
      const cs = this.contactsOf(orgId, s.id);
      const primary = cs.find((c) => c.isPrimary);
      return {
        id: s.id, companyName: s.companyName, industry: s.industry, website: s.website, email: s.email, status: s.status,
        contactCount: cs.length, primaryContact: primary ? { name: primary.name, email: primary.email } : null, updatedAt: s.updatedAt,
      };
    });
    return { items, total: rows.length };
  }
  async count(orgId: string) {
    return this.sponsors.filter((s) => s.orgId === orgId).length;
  }
  async get(orgId: string, id: string) {
    const s = this.mine(orgId, id);
    return s ? this.detail(s) : null;
  }
  async create(orgId: string, actorId: string, data: SponsorFields) {
    if (this.nameTaken(orgId, data.companyName)) throw new DuplicateSponsorError();
    const t = now();
    const s: SRow = { ...data, id: randomUUID(), orgId, createdAt: t, updatedAt: t };
    this.sponsors.push(s);
    this.record(orgId, actorId, "sponsor.created", s.id);
    return this.detail(s);
  }
  async update(orgId: string, actorId: string, id: string, patch: Partial<SponsorFields>) {
    const s = this.mine(orgId, id);
    if (!s) throw new NotFoundError("sponsor");
    if (patch.companyName && this.nameTaken(orgId, patch.companyName, id)) throw new DuplicateSponsorError();
    Object.assign(s, patch, { updatedAt: now() });
    this.record(orgId, actorId, "sponsor.updated", id);
    return this.detail(s);
  }
  async delete(orgId: string, actorId: string, id: string) {
    const s = this.mine(orgId, id);
    if (!s) throw new NotFoundError("sponsor");
    if (this.withAgreements.has(id)) throw new SponsorHasAgreementsError();
    this.sponsors = this.sponsors.filter((x) => x !== s);
    this.contacts = this.contacts.filter((c) => c.sponsorId !== id);
    this.record(orgId, actorId, "sponsor.deleted", id);
  }
  async addContact(orgId: string, actorId: string, sponsorId: string, data: ContactFields) {
    if (!this.mine(orgId, sponsorId)) throw new NotFoundError("sponsor");
    const existing = this.contacts.filter((c) => c.orgId === orgId && c.sponsorId === sponsorId);
    const isPrimary = data.isPrimary || existing.length === 0;
    if (isPrimary) for (const c of existing) c.isPrimary = false;
    const row: CRow = { ...data, isPrimary, id: randomUUID(), orgId, sponsorId, createdAt: now() };
    this.contacts.push(row);
    this.record(orgId, actorId, "sponsor.contact_added", sponsorId);
    return this.view(row);
  }
  async updateContact(orgId: string, actorId: string, sponsorId: string, contactId: string, patch: Partial<ContactFields>) {
    const c = this.contacts.find((x) => x.id === contactId && x.sponsorId === sponsorId && x.orgId === orgId);
    if (!c) throw new NotFoundError("contact");
    if (patch.isPrimary) for (const o of this.contacts) if (o.sponsorId === sponsorId && o.orgId === orgId && o !== c) o.isPrimary = false;
    Object.assign(c, patch);
    this.record(orgId, actorId, "sponsor.contact_updated", sponsorId);
    return this.view(c);
  }
  async deleteContact(orgId: string, actorId: string, sponsorId: string, contactId: string) {
    const i = this.contacts.findIndex((x) => x.id === contactId && x.sponsorId === sponsorId && x.orgId === orgId);
    if (i < 0) throw new NotFoundError("contact");
    this.contacts.splice(i, 1);
    this.record(orgId, actorId, "sponsor.contact_removed", sponsorId);
  }
  async activity(orgId: string, sponsorId: string, limit: number): Promise<ActivityView[]> {
    if (!this.mine(orgId, sponsorId)) throw new NotFoundError("sponsor");
    return this.log
      .filter((l) => l.orgId === orgId && l.entityId === sponsorId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit)
      .map((l) => ({ id: l.id, action: l.action, actorEmail: this.orgs.users.get(l.actorId)?.email ?? null, createdAt: l.createdAt }));
  }
}
