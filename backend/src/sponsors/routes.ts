import type { FastifyInstance } from "fastify";
import type { createGuards } from "../auth/guards.js";
import { NotFoundError } from "../errors.js";
import { assertCan } from "../lib/permissions.js";
import { assertWithinLimit, effectivePlan } from "../lib/plans.js";
import type { OrgStore } from "../orgs/store.js";
import {
  contactParams, createContactBody, createSponsorBody, listQuery, sponsorParams, updateContactBody, updateSponsorBody,
} from "./schemas.js";
import type { SponsorFields, SponsorStore } from "./store.js";

const DEFAULTS: Omit<SponsorFields, "companyName"> = {
  industry: null, website: null, description: null, email: null, phone: null, address: null, internalNotes: null, status: "PROSPECT",
};

export function registerSponsorRoutes(
  app: FastifyInstance,
  d: { sponsors: SponsorStore; orgStore: OrgStore; guards: ReturnType<typeof createGuards> },
): void {
  const pre = d.guards.requireMembership;
  const base = "/v1/organizations/:orgId/sponsors";

  // Sponsors hold commercial contacts and internal notes, so reading needs the same role as writing
  // (owner/administrator). Plain members see sponsor names only through the deliverables assigned to them (later).
  const read = (role: Parameters<typeof assertCan>[0]) => assertCan(role, "sponsors:read");
  const write = (role: Parameters<typeof assertCan>[0]) => assertCan(role, "sponsors:write");

  app.get(base, { preHandler: pre }, async (req) => {
    read(req.membership!.role);
    const q = listQuery.parse(req.query);
    const { items, total } = await d.sponsors.list(req.membership!.orgId, q);
    return { sponsors: items, total, page: q.page, pageSize: q.pageSize };
  });

  app.post(base, { preHandler: pre }, async (req, reply) => {
    const { orgId, role } = req.membership!;
    write(role);
    const body = createSponsorBody.parse(req.body);
    const [count, plan] = await Promise.all([d.sponsors.count(orgId), d.orgStore.getPlan(orgId)]);
    assertWithinLimit(effectivePlan(plan.status, plan.plan), "maxSponsors", count + 1);
    const defined = Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined));
    const created = await d.sponsors.create(orgId, req.auth!.userId, { ...DEFAULTS, ...defined } as SponsorFields);
    return reply.code(201).send(created);
  });

  app.get(`${base}/:sponsorId`, { preHandler: pre }, async (req) => {
    read(req.membership!.role);
    const { sponsorId } = sponsorParams.parse(req.params);
    const s = await d.sponsors.get(req.membership!.orgId, sponsorId);
    if (!s) throw new NotFoundError("sponsor");
    return s;
  });

  app.patch(`${base}/:sponsorId`, { preHandler: pre }, async (req) => {
    write(req.membership!.role);
    const { sponsorId } = sponsorParams.parse(req.params);
    const patch = updateSponsorBody.parse(req.body);
    return d.sponsors.update(req.membership!.orgId, req.auth!.userId, sponsorId, patch as Partial<SponsorFields>);
  });

  app.delete(`${base}/:sponsorId`, { preHandler: pre }, async (req, reply) => {
    write(req.membership!.role);
    const { sponsorId } = sponsorParams.parse(req.params);
    await d.sponsors.delete(req.membership!.orgId, req.auth!.userId, sponsorId);
    return reply.code(204).send();
  });

  app.get(`${base}/:sponsorId/activity`, { preHandler: pre }, async (req) => {
    read(req.membership!.role);
    const { sponsorId } = sponsorParams.parse(req.params);
    return { activity: await d.sponsors.activity(req.membership!.orgId, sponsorId, 50) };
  });

  app.post(`${base}/:sponsorId/contacts`, { preHandler: pre }, async (req, reply) => {
    write(req.membership!.role);
    const { sponsorId } = sponsorParams.parse(req.params);
    const body = createContactBody.parse(req.body);
    const contact = await d.sponsors.addContact(req.membership!.orgId, req.auth!.userId, sponsorId, {
      name: body.name, role: body.role ?? null, email: body.email ?? null, phone: body.phone ?? null, isPrimary: body.isPrimary ?? false,
    });
    return reply.code(201).send(contact);
  });

  app.patch(`${base}/:sponsorId/contacts/:contactId`, { preHandler: pre }, async (req) => {
    write(req.membership!.role);
    const { sponsorId, contactId } = contactParams.parse(req.params);
    const patch = updateContactBody.parse(req.body);
    return d.sponsors.updateContact(req.membership!.orgId, req.auth!.userId, sponsorId, contactId, patch);
  });

  app.delete(`${base}/:sponsorId/contacts/:contactId`, { preHandler: pre }, async (req, reply) => {
    write(req.membership!.role);
    const { sponsorId, contactId } = contactParams.parse(req.params);
    await d.sponsors.deleteContact(req.membership!.orgId, req.auth!.userId, sponsorId, contactId);
    return reply.code(204).send();
  });
}
