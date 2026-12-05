// DISPLAY ONLY. The backend (backend/src/lib/plans.ts) is the source of truth for limits and is the only
// place entitlements are enforced. Keep these numbers in sync when pricing changes.
export type PlanId = "STARTER" | "ORGANIZATION" | "PROFESSIONAL" | "AGENCY";

export interface PlanEntitlements {
  label: string;
  monthlyPriceEur: number;
  maxMembers: number;
  maxSponsors: number;
  maxActiveProjects: number;
  maxStorageMb: number;
  aiRequestsPerMonth: number;
  pdfReports: boolean;
  customBranding: boolean;
}

// Limits are server-side policy. The UI may display them, but enforcement
// always happens in server actions via assertWithinLimit().
export const PLANS: Record<PlanId, PlanEntitlements> = {
  STARTER: {
    label: "Starter",
    monthlyPriceEur: 0,
    maxMembers: 3,
    maxSponsors: 5,
    maxActiveProjects: 1,
    maxStorageMb: 200,
    aiRequestsPerMonth: 0,
    pdfReports: false,
    customBranding: false,
  },
  ORGANIZATION: {
    label: "Organization",
    monthlyPriceEur: 9,
    maxMembers: 10,
    maxSponsors: 25,
    maxActiveProjects: 5,
    maxStorageMb: 2_000,
    aiRequestsPerMonth: 50,
    pdfReports: true,
    customBranding: false,
  },
  PROFESSIONAL: {
    label: "Professional",
    monthlyPriceEur: 19,
    maxMembers: 30,
    maxSponsors: 100,
    maxActiveProjects: 25,
    maxStorageMb: 10_000,
    aiRequestsPerMonth: 300,
    pdfReports: true,
    customBranding: true,
  },
  AGENCY: {
    label: "Agency",
    monthlyPriceEur: 39,
    maxMembers: 100,
    maxSponsors: Number.POSITIVE_INFINITY,
    maxActiveProjects: Number.POSITIVE_INFINITY,
    maxStorageMb: 50_000,
    aiRequestsPerMonth: 1_500,
    pdfReports: true,
    customBranding: true,
  },
};
