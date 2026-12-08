import { describe, expect, it } from "vitest";
import { completionRate, getDisplayStatus } from "../src/lib/deliverables.js";

describe("deliverables", () => {
  it("calculates completion percentage", () => {
    expect(completionRate(3, 4)).toBe(75);
  });
  it("derives overdue status", () => {
    expect(getDisplayStatus("IN_PROGRESS", new Date("2026-12-01"), new Date("2026-12-03"))).toBe("OVERDUE");
  });
});
