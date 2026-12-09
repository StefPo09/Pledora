import type { AppDeps } from "../../src/app.js";
import type { TokenVerifier } from "../../src/auth/verifier.js";
import { FakeMailer } from "./fake-mailer.js";
import { MemoryInvitationStore } from "./memory-invitation-store.js";
import { MemoryOrgStore } from "./memory-store.js";

export function makeDeps(verifier: TokenVerifier, extra: Partial<AppDeps> = {}) {
  const orgStore = new MemoryOrgStore();
  const invitationStore = new MemoryInvitationStore(orgStore);
  const mailer = new FakeMailer();
  const deps: AppDeps = { verifier, orgStore, invitationStore, mailer, ...extra };
  return { deps, orgStore, invitationStore, mailer };
}
