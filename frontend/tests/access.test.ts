import { describe, expect, it } from "vitest";
import { decideAccess } from "@/lib/access";

describe("decideAccess", () => {
  it("sends signed-out users from the app to login, preserving where they were going", () => {
    expect(decideAccess("/dashboard", "", false)).toEqual({ action: "redirect", to: "/login?next=%2Fdashboard" });
    expect(decideAccess("/dashboard/new", "?a=1", false)).toEqual({ action: "redirect", to: "/login?next=%2Fdashboard%2Fnew%3Fa%3D1" });
  });
  it("lets signed-in users into the app", () => {
    expect(decideAccess("/dashboard", "", true)).toEqual({ action: "next" });
  });
  it("keeps signed-in users off login/register but not password reset", () => {
    expect(decideAccess("/login", "", true)).toEqual({ action: "redirect", to: "/dashboard" });
    expect(decideAccess("/register", "", true)).toEqual({ action: "redirect", to: "/dashboard" });
    expect(decideAccess("/reset-password", "", true)).toEqual({ action: "next" });
    expect(decideAccess("/login", "", false)).toEqual({ action: "next" });
  });
  it("does not treat look-alike paths as protected", () => {
    expect(decideAccess("/dashboardx", "", false)).toEqual({ action: "next" });
    expect(decideAccess("/invitations/accept", "", false)).toEqual({ action: "next" });
    expect(decideAccess("/", "", false)).toEqual({ action: "next" });
  });
});
