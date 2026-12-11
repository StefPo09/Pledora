// Fails (exit 1) while the legal documents still have gaps. Run before any public launch:
//   npm run check:legal
// Usage: node scripts/check-legal.mjs [path/to/legal.json]
import { readFileSync } from "node:fs";

const file = process.argv[2] ?? new URL("../src/content/legal.json", import.meta.url);
const legal = JSON.parse(readFileSync(file, "utf8"));

const blank = (v) => v === null || v === undefined || String(v).trim() === "";
const missing = [];
if (blank(legal.operator?.name)) missing.push("operator.name");
if (blank(legal.operator?.address)) missing.push("operator.address");
if (blank(legal.operator?.contactEmail)) missing.push("operator.contactEmail");
if (blank(legal.governingLaw)) missing.push("governingLaw");
if (blank(legal.supervisoryAuthority)) missing.push("supervisoryAuthority");
if (blank(legal.hostingProviders)) missing.push("hostingProviders");
if (legal.legalReviewComplete !== true) missing.push("legalReviewComplete");

if (missing.length > 0) {
  console.error("Legal documents are NOT ready to publish. Missing or unconfirmed:");
  for (const key of missing) console.error(`- ${key}`);
  console.error("Edit src/content/legal.json. Set legalReviewComplete to true only after a qualified lawyer has reviewed the texts.");
  process.exit(1);
}
console.log("Legal documents are complete.");
