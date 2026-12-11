import { describe, expect, it } from "vitest";
import { safeNextPath } from "@/lib/redirect";

describe("safeNextPath", () => {
  it.each(["/dashboard", "/dashboard/new", "/invitations/accept", "/dashboard?tab=members", "/a/b?x=1&y=2#frag"])(
    "allows same-origin path %s",
    (p) => expect(safeNextPath(p)).toBe(p),
  );

  it.each([
    ["//evil.com", "scheme-relative"],
    ["///evil.com", "triple slash"],
    ["/\\evil.com", "backslash"],
    ["\\\\evil.com", "double backslash"],
    ["https://evil.com", "absolute URL"],
    ["http://evil.com/dashboard", "absolute http URL"],
    ["javascript:alert(1)", "javascript scheme"],
    ["data:text/html,<script>", "data scheme"],
    ["evil.com", "bare host"],
    ["dashboard", "relative path"],
    ["/\t/evil.com", "tab (stripped by browsers)"],
    ["/\n/evil.com", "newline (stripped by browsers)"],
    ["/ /evil.com", "space"],
    ["/dash\\board", "embedded backslash"],
    ["", "empty"],
  ])("rejects %j (%s)", (p) => expect(safeNextPath(p)).toBe("/dashboard"));

  it("handles null/undefined and custom fallbacks", () => {
    expect(safeNextPath(null)).toBe("/dashboard");
    expect(safeNextPath(undefined, "/x")).toBe("/x");
  });
  it("rejects absurdly long values", () => {
    expect(safeNextPath("/" + "a".repeat(3000))).toBe("/dashboard");
  });
});
