import { MemoryInvitationStore } from "./support/memory-invitation-store.js";
import { MemoryOrgStore } from "./support/memory-store.js";
import { runInvitationContract } from "./support/invitation-contract.js";

runInvitationContract("memory", async () => {
  const orgs = new MemoryOrgStore();
  return {
    orgs,
    invs: new MemoryInvitationStore(orgs),
    seedMember: async (orgId, userId, role) => {
      orgs.members.push({ userId, orgId, role, createdAt: new Date() });
    },
  };
});
