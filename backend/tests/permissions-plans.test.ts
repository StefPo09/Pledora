import { describe, expect, it } from "vitest";
import { assertCan, can, ForbiddenError } from "../src/lib/permissions.js";
import { assertWithinLimit, effectivePlan, PlanLimitError, PLANS } from "../src/lib/plans.js";

describe("role permissions", () => {
  it("only owners manage billing", () => {
    expect(can("OWNER", "billing.manage")).toBe(true);
    expect(can("ADMIN", "billing.manage")).toBe(false);
  });
  it("rejects unauthorized actions", () => {
    expect(() => assertCan("VIEWER", "project.edit")).toThrow(ForbiddenError);
  });
});

describe("plan limits", () => {
  it("uses starter for lapsed subscriptions", () => {
    expect(effectivePlan("PAST_DUE", "PROFESSIONAL")).toBe("STARTER");
  });
  it("rejects values beyond a limit", () => {
    expect(() => assertWithinLimit("STARTER", "maxMembers", PLANS.STARTER.maxMembers + 1)).toThrow(PlanLimitError);
  });
});
