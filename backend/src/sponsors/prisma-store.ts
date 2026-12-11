import { Prisma, type PrismaClient } from "../generated/prisma/client.js";
import { DuplicateSponsorError, NotFoundError, SponsorHasAgreementsError } from "../errors.js";
import type {
  ActivityView, ContactFields, ContactView, ListQuery, SponsorDetail, SponsorFields, SponsorStatus, SponsorStore, SponsorSummary,
} from "./store.js";

type Tx = Prisma.TransactionClient;

/**
 * Prisma's `contains` passes the text to LIKE/ILIKE without escaping wildcards, so a search for "%" would match
 * everything and "_" any single character. Escape them (and the escape character itself) so search is literal.
 * PostgreSQL's default LIKE escape character is the backslash.
 */
export function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

const contactSelect = {
  id: true, sponsorId: true, name: true, role: true, email: true, phone: true, isPrimary: true, createdAt: true,
} satisfies Prisma.SponsorContactSelect;
const detailInclude = {
  contacts: { select: contactSelect, orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }] },
} satisfies Prisma.SponsorInclude;

function toDetail(s: Prisma.SponsorGetPayload<{ include: typeof detailInclude }>): SponsorDetail {
  return {
    id: s.id, companyName: s.companyName, industry: s.industry, website: s.website, description: s.description,
    email: s.email, phone: s.phone, address: s.address, internalNotes: s.internalNotes,
    status: s.status as SponsorStatus, createdAt: s.createdAt, updatedAt: s.updatedAt, contacts: s.contacts,
  };
}

export class PrismaSponsorStore implements SponsorStore {
  constructor(private readonly db: PrismaClient) {}

  async list(orgId: string, q: ListQuery) {
    const text = q.q ? escapeLike(q.q) : undefined;
    const where: Prisma.SponsorWhereInput = {
      organizationId: orgId,
      ...(q.status ? { status: q.status } : {}),
      // `text` is LIKE-escaped, so "100%" matches literally.
      ...(text
        ? {
            OR: [
              { companyName: { contains: text, mode: "insensitive" } },
              { industry: { contains: text, mode: "insensitive" } },
              { email: { contains: text, mode: "insensitive" } },
              { contacts: { some: { OR: [{ name: { contains: text, mode: "insensitive" } }, { email: { contains: text, mode: "insensitive" } }] } } },
            ],
          }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.db.sponsor.findMany({
        where,
        orderBy: [{ [q.sort]: q.order }, { id: "asc" }],
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        include: {
          _count: { select: { contacts: true } },
          contacts: { where: { isPrimary: true }, take: 1, select: { name: true, email: true } },
        },
      }),
      this.db.sponsor.count({ where }),
    ]);
    const items: SponsorSummary[] = rows.map((r) => ({
      id: r.id, companyName: r.companyName, industry: r.industry, website: r.website, email: r.email,
      status: r.status as SponsorStatus, contactCount: r._count.contacts, primaryContact: r.contacts[0] ?? null, updatedAt: r.updatedAt,
    }));
    return { items, total };
  }

  count(orgId: string): Promise<number> {
    return this.db.sponsor.count({ where: { organizationId: orgId } });
  }

  async get(orgId: string, sponsorId: string): Promise<SponsorDetail | null> {
    const s = await this.db.sponsor.findFirst({ where: { id: sponsorId, organizationId: orgId }, include: detailInclude });
    return s ? toDetail(s) : null;
  }

  private async assertNameFree(tx: Tx, orgId: string, name: string, exceptId?: string) {
    const clash = await tx.sponsor.findFirst({
      where: { organizationId: orgId, companyName: { equals: name, mode: "insensitive" }, ...(exceptId ? { NOT: { id: exceptId } } : {}) },
      select: { id: true },
    });
    if (clash) throw new DuplicateSponsorError();
  }

  private log(tx: Tx, orgId: string, actorId: string, action: string, sponsorId: string, metadata?: Prisma.InputJsonValue) {
    return tx.activityLog.create({
      data: { organizationId: orgId, actorId, action, entityType: "sponsor", entityId: sponsorId, ...(metadata ? { metadata } : {}) },
    });
  }

  async create(orgId: string, actorId: string, data: SponsorFields): Promise<SponsorDetail> {
    try {
      return await this.db.$transaction(async (tx) => {
        await this.assertNameFree(tx, orgId, data.companyName);
        const s = await tx.sponsor.create({ data: { ...data, organizationId: orgId }, include: detailInclude });
        await this.log(tx, orgId, actorId, "sponsor.created", s.id);
        return toDetail(s);
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") throw new DuplicateSponsorError();
      throw err;
    }
  }

  async update(orgId: string, actorId: string, sponsorId: string, patch: Partial<SponsorFields>): Promise<SponsorDetail> {
    try {
      return await this.db.$transaction(async (tx) => {
        const existing = await tx.sponsor.findFirst({ where: { id: sponsorId, organizationId: orgId }, select: { id: true } });
        if (!existing) throw new NotFoundError("sponsor");
        if (patch.companyName) await this.assertNameFree(tx, orgId, patch.companyName, sponsorId);
        const s = await tx.sponsor.update({ where: { id: sponsorId }, data: patch, include: detailInclude });
        await this.log(tx, orgId, actorId, "sponsor.updated", sponsorId, { fields: Object.keys(patch) });
        return toDetail(s);
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") throw new DuplicateSponsorError();
      throw err;
    }
  }

  async delete(orgId: string, actorId: string, sponsorId: string): Promise<void> {
    try {
      await this.db.$transaction(async (tx) => {
        const existing = await tx.sponsor.findFirst({ where: { id: sponsorId, organizationId: orgId }, select: { id: true } });
        if (!existing) throw new NotFoundError("sponsor");
        if ((await tx.agreement.count({ where: { sponsorId, organizationId: orgId } })) > 0) throw new SponsorHasAgreementsError();
        await tx.sponsor.delete({ where: { id: sponsorId } });
        // The sponsor row is gone, but the log (scoped to the organization) keeps the fact it was deleted.
        await this.log(tx, orgId, actorId, "sponsor.deleted", sponsorId);
      });
    } catch (err) {
      // Safety net if an agreement appears between the check and the delete (FK is ON DELETE RESTRICT).
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2003") throw new SponsorHasAgreementsError();
      throw err;
    }
  }

  private async requireSponsor(tx: Tx, orgId: string, sponsorId: string) {
    const s = await tx.sponsor.findFirst({ where: { id: sponsorId, organizationId: orgId }, select: { id: true } });
    if (!s) throw new NotFoundError("sponsor");
  }

  async addContact(orgId: string, actorId: string, sponsorId: string, data: ContactFields): Promise<ContactView> {
    return this.db.$transaction(async (tx) => {
      await this.requireSponsor(tx, orgId, sponsorId);
      const existing = await tx.sponsorContact.count({ where: { sponsorId, organizationId: orgId } });
      const isPrimary = data.isPrimary || existing === 0;
      if (isPrimary) await tx.sponsorContact.updateMany({ where: { sponsorId, organizationId: orgId, isPrimary: true }, data: { isPrimary: false } });
      const c = await tx.sponsorContact.create({ data: { ...data, isPrimary, organizationId: orgId, sponsorId }, select: contactSelect });
      await this.log(tx, orgId, actorId, "sponsor.contact_added", sponsorId, { contactId: c.id });
      return c;
    });
  }

  async updateContact(orgId: string, actorId: string, sponsorId: string, contactId: string, patch: Partial<ContactFields>): Promise<ContactView> {
    return this.db.$transaction(async (tx) => {
      const current = await tx.sponsorContact.findFirst({ where: { id: contactId, sponsorId, organizationId: orgId }, select: { id: true } });
      if (!current) throw new NotFoundError("contact");
      if (patch.isPrimary) {
        await tx.sponsorContact.updateMany({ where: { sponsorId, organizationId: orgId, isPrimary: true, NOT: { id: contactId } }, data: { isPrimary: false } });
      }
      const c = await tx.sponsorContact.update({ where: { id: contactId }, data: patch, select: contactSelect });
      await this.log(tx, orgId, actorId, "sponsor.contact_updated", sponsorId, { contactId, fields: Object.keys(patch) });
      return c;
    });
  }

  async deleteContact(orgId: string, actorId: string, sponsorId: string, contactId: string): Promise<void> {
    await this.db.$transaction(async (tx) => {
      const res = await tx.sponsorContact.deleteMany({ where: { id: contactId, sponsorId, organizationId: orgId } });
      if (res.count !== 1) throw new NotFoundError("contact");
      await this.log(tx, orgId, actorId, "sponsor.contact_removed", sponsorId, { contactId });
    });
  }

  async activity(orgId: string, sponsorId: string, limit: number): Promise<ActivityView[]> {
    const exists = await this.db.sponsor.findFirst({ where: { id: sponsorId, organizationId: orgId }, select: { id: true } });
    if (!exists) throw new NotFoundError("sponsor");
    const rows = await this.db.activityLog.findMany({
      where: { organizationId: orgId, entityType: "sponsor", entityId: sponsorId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit,
      include: { actor: { select: { email: true } } },
    });
    return rows.map((r) => ({ id: r.id, action: r.action, actorEmail: r.actor?.email ?? null, createdAt: r.createdAt }));
  }
}
