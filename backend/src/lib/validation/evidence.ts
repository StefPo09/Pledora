import { z } from "zod";

export const MAX_EVIDENCE_BYTES = 10 * 1024 * 1024;
export const evidenceLinkSchema = z.url().refine((url) => ["http:", "https:"].includes(new URL(url).protocol));

export function sniffMime(bytes: Uint8Array): string | undefined {
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) return "application/pdf";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  return undefined;
}

export function buildStoragePath(orgId: string, deliverableId: string, evidenceId: string, extension: string) {
  if (!/^[a-f0-9-]{36}$/i.test(orgId) || !/^[a-f0-9-]{36}$/i.test(deliverableId) || !/^[a-f0-9-]{36}$/i.test(evidenceId)) {
    throw new Error("Invalid storage identifier");
  }
  return `${orgId}/${deliverableId}/${evidenceId}.${extension}`;
}

export function validateEvidenceFile(input: { bytes: Uint8Array; mime: string; filename: string }) {
  if (input.bytes.byteLength > MAX_EVIDENCE_BYTES) throw new Error("File too large");
  const detected = sniffMime(input.bytes);
  if (!detected || detected !== input.mime) throw new Error("Unsupported or mismatched file type");
  return detected;
}
