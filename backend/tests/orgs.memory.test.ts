import { MemoryOrgStore } from "./support/memory-store.js";
import { runStoreContract } from "./support/store-contract.js";

runStoreContract("memory", async () => {
  const s = new MemoryOrgStore();
  Object.assign(s, {
    __seedMember: async (orgId: string, userId: string) => {
      s.members.push({ userId, orgId, role: "MEMBER", createdAt: new Date() });
    },
  });
  return s;
});
