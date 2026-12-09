import { describe, expect, it } from "vitest";
import { buildStoragePath, evidenceLinkSchema, MAX_EVIDENCE_BYTES, sniffMime, validateEvidenceFile } from "../src/lib/validation/evidence.js";

describe("evidence", () => {
  it("detects PNG and PDF signatures", () => {
    expect(sniffMime(Uint8Array.from([0x89, 0x50, 0x4e, 0x47]))).toBe("image/png");
    expect(sniffMime(Uint8Array.from([0x25, 0x50, 0x44, 0x46]))).toBe("application/pdf");
  });

  it("validates external links", () => {
    expect(evidenceLinkSchema.safeParse("https://example.com/evidence").success).toBe(true);
  });

  it("builds UUID-only storage paths", () => {
    const org = "00000000-0000-4000-8000-000000000001";
    const project = "00000000-0000-4000-8000-000000000002";
    const evidence = "00000000-0000-4000-8000-000000000003";
    expect(buildStoragePath(org, project, evidence, "png")).toBe(`${org}/${project}/${evidence}.png`);
  });

  it("exports a maximum evidence size", () => {
    expect(MAX_EVIDENCE_BYTES).toBeGreaterThan(0);
  });

  it("validates file size and detected type", () => {
    const bytes = Uint8Array.from([0x89, 0x50, 0x4e, 0x47]);
    expect(validateEvidenceFile({ bytes, mime: "image/png", filename: "image.png" })).toBe("image/png");
    expect(() => validateEvidenceFile({ bytes, mime: "application/pdf", filename: "image.png" })).toThrow();
  });
});
