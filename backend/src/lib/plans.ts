export type PlanId = "STARTER" | "ORGANIZATION" | "PROFESSIONAL" | "AGENCY";

export const PLANS = {
  STARTER: { maxMembers: 3, maxSponsors: 5, maxActiveProjects: 1, maxStorageMb: 200, aiRequestsPerMonth: 0 },
  ORGANIZATION: { maxMembers: 10, maxSponsors: 25, maxActiveProjects: 5, maxStorageMb: 2000, aiRequestsPerMonth: 50 },
  PROFESSIONAL: { maxMembers: 30, maxSponsors: 100, maxActiveProjects: 25, maxStorageMb: 10000, aiRequestsPerMonth: 300 },
  AGENCY: { maxMembers: 100, maxSponsors: Number.POSITIVE_INFINITY, maxActiveProjects: Number.POSITIVE_INFINITY, maxStorageMb: 50000, aiRequestsPerMonth: 1500 },
} as const;

export class PlanLimitError extends Error {
  constructor(message: string) { super(message); this.name = "PlanLimitError"; }
}

export function effectivePlan(subscriptionStatus?: string, plan: PlanId = "STARTER"): PlanId {
  return subscriptionStatus === "ACTIVE" || subscriptionStatus === "TRIALING" ? plan : "STARTER";
}

export function canUse(plan: PlanId, resource: keyof typeof PLANS.STARTER): boolean {
  return PLANS[plan][resource] > 0;
}

export function assertWithinLimit(plan: PlanId, resource: keyof typeof PLANS.STARTER, amount: number) {
  if (amount > PLANS[plan][resource]) throw new PlanLimitError(`Plan limit exceeded for ${resource}`);
}
