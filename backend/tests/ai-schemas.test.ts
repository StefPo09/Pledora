import { describe, expect, it } from "vitest";
import { agreementAnalysisSchema, parseAiJson } from "../src/lib/ai/schemas.js";
import { wrapUntrustedDocument } from "../src/lib/ai/prompts.js";

describe("AI schemas", () => {
  it("rejects malformed agreement analysis", () => {
    expect(agreementAnalysisSchema.safeParse({ parties: [] }).success).toBe(false);
  });

  it("parses valid agreement analysis JSON", () => {
    const value = parseAiJson(JSON.stringify({
      parties: ["Acme SRL", "Club Alpha"],
      obligations: ["Deliver report"],
      deliverables: ["Report"],
      deadlines: ["2026-12-31"],
    }));
    expect(value.parties).toHaveLength(2);
  });

  it("wraps untrusted document content", () => {
    expect(wrapUntrustedDocument("hello")).toContain("<untrusted_document>");
  });
});
