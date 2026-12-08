import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { createGuards } from "../auth/guards.js";
import { assertCan } from "../lib/permissions.js";
import type { OrgStore } from "./store.js";

const roleSchema = z.enum(["OWNER", "ADMIN", "MEMBER"]);
const orgId = z.object({ orgId: z.uuid() });
const memberParams = z.object({ orgId: z.uuid(), userId: z.uuid() });

const createBody = z.strictObject({ name: z.string().trim().min(2).max(100) });
const updateBody = z
  .strictObject({
    name: z.string().trim().min(2).max(100),
    description: z.string().trim().max(1000).nullable(),
    // http(s) only: rejects javascript:/data: URLs that could be rendered as links later.
    website: z.url({ protocol: /^https?$/, hostname: z.regexes.domain }).max(2048).nullable(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Provide at least one field to update.");
const roleBody = z.strictObject({ role: roleSchema });

export function registerOrgRoutes(
  app: FastifyInstance,
  store: OrgStore,
  guards: ReturnType<typeof createGuards>,
  opts: { createOrgPerMinute: number },
): void {
  const { authenticate, requireMembership } = guards;

  // Called by the frontend right after sign-in: syncs the Supabase user into our database.
  app.get("/v1/me", { preHandler: authenticate }, async (req) => {
    const { userId, email } = req.auth!;
    await store.upsertUser({ id: userId, email });
    return { id: userId, email, organizations: await store.listForUser(userId) };
  });

  app.post(
    "/v1/organizations",
    { preHandler: authenticate, config: { rateLimit: { max: opts.createOrgPerMinute, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const body = createBody.parse(req.body);
      const { userId, email } = req.auth!;
      await store.upsertUser({ id: userId, email });
      const org = await store.createOrganization({ name: body.name, ownerId: userId });
      return reply.code(201).send({ ...org, role: "OWNER" });
    },
  );

  app.get("/v1/organizations", { preHandler: authenticate }, async (req) => ({
    organizations: await store.listForUser(req.auth!.userId),
  }));

  app.get("/v1/organizations/:orgId", { preHandler: requireMembership }, async (req) => {
    const { orgId: id } = orgId.parse(req.params);
    const org = await store.getOrganization(id);
    return { ...org, role: req.membership!.role };
  });

  app.patch("/v1/organizations/:orgId", { preHandler: requireMembership }, async (req) => {
    assertCan(req.membership!.role, "org:manage");
    const patch = updateBody.parse(req.body);
    return store.updateOrganization(req.membership!.orgId, req.auth!.userId, patch);
  });

  app.get("/v1/organizations/:orgId/members", { preHandler: requireMembership }, async (req) => ({
    members: await store.listMembers(req.membership!.orgId),
  }));

  app.patch("/v1/organizations/:orgId/members/:userId", { preHandler: requireMembership }, async (req) => {
    assertCan(req.membership!.role, "members:manage");
    const { userId } = memberParams.parse(req.params);
    const { role } = roleBody.parse(req.body);
    return store.changeRole(req.membership!.orgId, req.auth!.userId, userId, role);
  });

  app.delete("/v1/organizations/:orgId/members/:userId", { preHandler: requireMembership }, async (req, reply) => {
    const { userId } = memberParams.parse(req.params);
    const leavingSelf = userId === req.auth!.userId;
    // Anyone may leave an organization; removing someone else needs members:manage.
    if (!leavingSelf) assertCan(req.membership!.role, "members:manage");
    await store.removeMember(req.membership!.orgId, req.auth!.userId, userId);
    return reply.code(204).send();
  });
}
