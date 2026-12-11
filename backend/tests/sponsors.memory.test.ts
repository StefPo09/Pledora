import { MemoryOrgStore } from "./support/memory-store.js";
import { MemorySponsorStore } from "./support/memory-sponsor-store.js";
import { runSponsorContract } from "./support/sponsor-contract.js";

runSponsorContract("memory", async () => {
  const orgs = new MemoryOrgStore();
  const sponsors = new MemorySponsorStore(orgs);
  return { orgs, sponsors, seedAgreement: async (_orgId, sponsorId) => void sponsors.withAgreements.add(sponsorId) };
});
