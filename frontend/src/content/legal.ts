import raw from "./legal.json";

/**
 * Facts the Privacy Policy and Terms of Service need but that only the operator can supply. They are `null` until
 * filled in (src/content/legal.json). While anything is missing, or no lawyer has reviewed the texts, the legal pages
 * show a visible draft notice, and `npm run check:legal` fails so the gap cannot go unnoticed at launch.
 */
export interface LegalConfig {
  lastUpdated: string;
  legalReviewComplete: boolean;
  operator: { name: string | null; address: string | null; contactEmail: string | null };
  governingLaw: string | null;
  supervisoryAuthority: string | null;
  /** Named in the Privacy Policy, e.g. "Vercel (website) and Render (API servers)". */
  hostingProviders: string | null;
}

export const LEGAL: LegalConfig = raw as LegalConfig;

/** Must list exactly the keys scripts/check-legal.mjs reports (a test keeps the two in sync). */
export function missingLegalFields(l: LegalConfig): string[] {
  const missing: string[] = [];
  const blank = (v: string | null) => v === null || v.trim() === "";
  if (blank(l.operator.name)) missing.push("operator.name");
  if (blank(l.operator.address)) missing.push("operator.address");
  if (blank(l.operator.contactEmail)) missing.push("operator.contactEmail");
  if (blank(l.governingLaw)) missing.push("governingLaw");
  if (blank(l.supervisoryAuthority)) missing.push("supervisoryAuthority");
  if (blank(l.hostingProviders)) missing.push("hostingProviders");
  if (!l.legalReviewComplete) missing.push("legalReviewComplete");
  return missing;
}

export interface Processor {
  id: string;
  name: string;
  does: string;
  data: string;
  /** "active": the code calls it today. "planned": not wired up; the policy says so and must change before launch. */
  status: "active" | "planned";
  /** Regexes that detect real use in the source. tests/legal-sync.test.ts keeps this list honest in both directions. */
  detect: RegExp[];
}

export const PROCESSORS: Processor[] = [
  {
    id: "supabase",
    name: "Supabase",
    does: "Authentication (sign-up, sign-in, email verification, password reset) and the PostgreSQL database that stores your organization's data.",
    data: "Your email address and password credentials; all account and organization data described above.",
    status: "active",
    detect: [/@supabase\/ssr/, /@supabase\/supabase-js/],
  },
  {
    id: "resend",
    name: "Resend",
    does: "Delivers the invitation emails that organization owners send.",
    data: "The invited person's email address, the organization name and the inviter's email address (inside the message).",
    status: "active",
    detect: [/api\.resend\.com/],
  },
  {
    id: "stripe",
    name: "Stripe",
    does: "Payment processing for paid plans.",
    data: "Billing details needed to take payment.",
    status: "planned",
    detect: [/api\.stripe\.com/, /from ["']stripe["']/],
  },
  {
    id: "gemini",
    name: "Google (Gemini API)",
    does: "Optional AI assistance, such as suggesting deliverables from an agreement you choose to analyze.",
    data: "Only the text you explicitly submit for analysis.",
    status: "planned",
    detect: [/generativelanguage\.googleapis\.com/, /@google\/genai/, /@google\/generative-ai/],
  },
];

/** Browser storage used by the app. tests/legal-sync.test.ts checks every "pledora:*" key in the code is listed here. */
export const BROWSER_STORAGE: { key: string; kind: string; purpose: string; lifetime: string }[] = [
  { key: "sb-<project>-auth-token", kind: "Cookie (first-party)", purpose: "Keeps you signed in. Set by our authentication provider, Supabase.", lifetime: "Until you sign out or the session expires." },
  { key: "pledora:theme", kind: "Local storage", purpose: "Remembers your light or dark theme choice.", lifetime: "Until you clear it or choose System." },
  { key: "pledora:current-org", kind: "Local storage", purpose: "Remembers which of your organizations you were viewing.", lifetime: "Until you clear your browser data." },
  { key: "pledora:pending-invitation", kind: "Local storage", purpose: "Holds an invitation link's code while you sign in or verify your email so you can finish joining.", lifetime: "Removed once used, and expires after 1 hour." },
];
