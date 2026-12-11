import { describe, expect, it } from "vitest";
import { safeHttpUrl } from "@/lib/url";

describe("safeHttpUrl", () => {
  it("passes http(s) links through", () => {
    expect(safeHttpUrl("https://acme.example/about")).toBe("https://acme.example/about");
    expect(safeHttpUrl("http://acme.example")).toBe("http://acme.example/");
  });
  it.each(["javascript:alert(1)", "data:text/html,x", "vbscript:x", "ftp://acme.example", "file:///etc/passwd", "acme.example", "", "//evil.example"])(
    "rejects %j",
    (v) => expect(safeHttpUrl(v)).toBeNull(),
  );
  it("handles null and undefined", () => {
    expect(safeHttpUrl(null)).toBeNull();
    expect(safeHttpUrl(undefined)).toBeNull();
  });
});
