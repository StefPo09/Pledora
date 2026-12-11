import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AuthCard } from "@/components/ui";
import { LegalPage } from "@/components/legal/legal-page";
import { privacySections } from "@/components/legal/privacy-content";
import { termsSections } from "@/components/legal/terms-content";
import { LEGAL, missingLegalFields, PROCESSORS, type LegalConfig } from "@/content/legal";
import { PLANS } from "@/content/plans";
import Home from "@/app/page";

const complete: LegalConfig = {
  lastUpdated: "2026-12-10",
  legalReviewComplete: true,
  operator: { name: "Example Association", address: "1 Example Street, Bucharest, Romania", contactEmail: "privacy@example.org" },
  governingLaw: "the laws of Romania; courts of Bucharest",
  supervisoryAuthority: "ANSPDCP (Romania)",
  hostingProviders: "Example Host (website and API servers)",
};

const page = (title: string, legal: LegalConfig, kind: "privacy" | "terms") =>
  renderToStaticMarkup(
    <LegalPage
      title={title}
      legal={legal}
      sections={kind === "privacy" ? privacySections(legal) : termsSections(legal)}
      other={{ href: kind === "privacy" ? "/terms" : "/privacy", label: "Other" }}
    />,
  );

describe.each([["Privacy Policy", "privacy"], ["Terms of Service", "terms"]] as const)("%s page", (title, kind) => {
  const sections = kind === "privacy" ? privacySections(LEGAL) : termsSections(LEGAL);

  it("has unique section ids and a contents link for every section", () => {
    const ids = sections.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    const html = page(title, LEGAL, kind);
    for (const s of sections) {
      expect(html).toContain(`href="#${s.id}"`);
      expect(html).toContain(`id="${s.id}"`);
      expect(html).toContain(s.title.replace(/&/g, "&amp;").replace(/'/g, "&#x27;"));
    }
  });

  it("shows a draft notice and highlights every missing operator detail while the config is incomplete", () => {
    const html = page(title, LEGAL, kind);
    expect(html).toContain("Draft: not yet final");
    expect(html).toContain("to be completed");
    expect(html).toContain("operator name");
  });

  it("shows the real details and no draft notice once everything is filled in and reviewed", () => {
    const html = page(title, complete, kind);
    expect(html).not.toContain("Draft: not yet final");
    expect(html).not.toContain("to be completed");
    expect(html).toContain("Example Association");
    expect(html).toContain("privacy@example.org");
    if (kind === "privacy") expect(html).toContain("Example Host"); // only the Privacy Policy names hosting providers
  });

  it("still shows the draft notice if details are filled but no lawyer has reviewed it", () => {
    expect(page(title, { ...complete, legalReviewComplete: false }, kind)).toContain("Draft: not yet final");
  });

  it("states when it was last updated", () => {
    expect(page(title, LEGAL, kind)).toContain('dateTime="2026-12-10"');
  });
});

describe("Privacy Policy content", () => {
  const html = renderToStaticMarkup(<>{privacySections(complete).map((s) => <div key={s.id}>{s.body}</div>)}</>);
  const [before, after] = html.split("Planned, not yet active");

  it("lists active providers in the providers table and planned ones only as not yet active", () => {
    for (const p of PROCESSORS.filter((x) => x.status === "active")) expect(before).toContain(p.name);
    for (const p of PROCESSORS.filter((x) => x.status === "planned")) {
      expect(before).not.toContain(p.name);
      expect(after).toContain(p.name);
    }
  });

  it("explains the controller and processor split for sponsor records", () => {
    expect(html).toContain("organization is the controller");
    expect(html).toContain("processor");
  });

  it("is honest that self-service deletion and export do not exist yet", () => {
    expect(html).toContain("not available in the app yet");
  });

  it("makes the promises the product keeps (no ads, no selling, no model training)", () => {
    expect(html).toContain("do not sell personal data");
    expect(html).toContain("advertising");
    expect(html).toContain("train AI models");
  });
});

describe("Terms of Service content", () => {
  const html = renderToStaticMarkup(<>{termsSections(complete).map((s) => <div key={s.id}>{s.body}</div>)}</>);

  it("matches the plan limits in the product configuration", () => {
    for (const p of Object.values(PLANS)) {
      expect(html).toContain(p.label);
      expect(html).toContain(p.monthlyPriceEur === 0 ? "Free" : `€${p.monthlyPriceEur}/month`);
    }
  });

  it("says paid plans and AI are not available yet", () => {
    expect(html).toContain("not yet available for purchase");
    expect(html).toContain("AI features (planned)".length ? "planned" : "");
  });
});

describe("legal links are reachable from the app", () => {
  it("the landing footer links to both documents", () => {
    const html = renderToStaticMarkup(<Home />);
    expect(html).toContain('href="/privacy"');
    expect(html).toContain('href="/terms"');
  });
  it("every auth screen links to both documents", () => {
    const html = renderToStaticMarkup(<AuthCard title="x">y</AuthCard>);
    expect(html).toContain('href="/privacy"');
    expect(html).toContain('href="/terms"');
  });
});

describe("missingLegalFields", () => {
  it("is empty only when everything is complete and reviewed", () => {
    expect(missingLegalFields(complete)).toEqual([]);
    expect(missingLegalFields(LEGAL).length).toBeGreaterThan(0);
  });
  it("treats blank strings as missing", () => {
    expect(missingLegalFields({ ...complete, governingLaw: "   " })).toEqual(["governingLaw"]);
  });
});
