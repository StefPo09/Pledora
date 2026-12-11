import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime } from "@/lib/format";
import { canEditOrganization, canManageMembers, canManageSponsors, ROLE_LABEL } from "@/lib/permissions";
import { describeActivity, STATUS_LABEL } from "@/lib/sponsor-labels";

describe("ui permissions mirror the backend matrix", () => {
  it("only owners manage members and the organization", () => {
    expect(canManageMembers("OWNER")).toBe(true);
    expect(canManageMembers("ADMIN")).toBe(false);
    expect(canManageMembers("MEMBER")).toBe(false);
    expect(canEditOrganization("OWNER")).toBe(true);
    expect(canEditOrganization("ADMIN")).toBe(false);
  });
  it("has a label for every role", () => {
    expect(ROLE_LABEL).toEqual({ OWNER: "Owner", ADMIN: "Administrator", MEMBER: "Member" });
  });
});

describe("formatDate", () => {
  it("formats in UTC regardless of the machine's time zone", () => {
    expect(formatDate("2026-12-17T23:59:59Z")).toBe("Dec 17, 2026");
    expect(formatDate("2026-01-01T00:00:00Z")).toBe("Jan 1, 2026");
  });
  it("returns an empty string for invalid input", () => {
    expect(formatDate("not a date")).toBe("");
  });
});

describe("sponsor helpers", () => {
  it("only owners and administrators manage sponsors (mirrors the backend)", () => {
    expect(canManageSponsors("OWNER")).toBe(true);
    expect(canManageSponsors("ADMIN")).toBe(true);
    expect(canManageSponsors("MEMBER")).toBe(false);
  });
  it("labels every status and falls back to the raw action for unknown activity", () => {
    expect(Object.keys(STATUS_LABEL)).toEqual(["PROSPECT", "ACTIVE", "PAUSED", "FORMER"]);
    expect(describeActivity("sponsor.created")).toBe("Sponsor created");
    expect(describeActivity("something.new")).toBe("something.new");
  });
  it("formats date and time in UTC", () => {
    expect(formatDateTime("2026-12-09T14:05:00Z")).toBe("Dec 9, 2026, 14:05 UTC");
    expect(formatDateTime("bad")).toBe("");
  });
});
