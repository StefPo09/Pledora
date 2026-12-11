import Link from "next/link";
import { PLANS, type PlanId } from "@/content/plans";
import type { LegalConfig } from "@/content/legal";
import { Fill, Table, type LegalSection } from "./legal-page";

const ORDER: PlanId[] = ["STARTER", "ORGANIZATION", "PROFESSIONAL", "AGENCY"];

export function termsSections(l: LegalConfig): LegalSection[] {
  const email = <Fill value={l.operator.contactEmail} label="contact email" />;
  const n = (v: number) => (Number.isFinite(v) ? v.toLocaleString("en") : "unlimited");

  return [
    {
      id: "agreement",
      title: "Agreement and early-stage notice",
      body: (
        <>
          <p>
            These terms are an agreement between you and <Fill value={l.operator.name} label="operator name" />,{" "}
            <Fill value={l.operator.address} label="operator address" /> (&quot;we&quot;, &quot;us&quot;), and govern your use of the Pledora website and
            application (the &quot;Service&quot;). By creating an account or using the Service you agree to them and acknowledge our{" "}
            <Link href="/privacy">Privacy Policy</Link>. If you do not agree, do not use the Service.
          </p>
          <p>
            Pledora is an early-stage product. Features described as planned or coming later are not part of the Service until they are released,
            and the Service may change, be interrupted, or contain errors.
          </p>
        </>
      ),
    },
    {
      id: "accounts",
      title: "Accounts",
      body: (
        <ul>
          <li>You must be at least 18, or able to enter into a binding contract where you live.</li>
          <li>If you use Pledora for an organization, you confirm you are authorized to act for it.</li>
          <li>Give accurate information and keep your sign-in details secret. You are responsible for activity under your account; tell us promptly if you suspect misuse.</li>
          <li>Verify your email address. Invitations are bound to the email address they were sent to.</li>
        </ul>
      ),
    },
    {
      id: "organizations",
      title: "Organizations, owners and roles",
      body: (
        <>
          <p>
            An organization has one or more <strong>owners</strong>, who manage its settings, members and (when available) billing;{" "}
            <strong>administrators</strong>, who manage sponsor records; and <strong>members</strong>. What each role can do is enforced by the
            Service, and owners are responsible for choosing roles sensibly and for removing people who should no longer have access.
          </p>
          <p>
            An organization must always keep at least one owner. If you leave or are removed, you lose access to that organization&apos;s data.
          </p>
        </>
      ),
    },
    {
      id: "content",
      title: "Your content and personal data",
      body: (
        <>
          <p>
            &quot;Your Content&quot; is what you or your organization enter into the Service, including sponsor records and contact details. It stays yours.
            You give us the limited right to host, process and display it solely to provide the Service to you.
          </p>
          <p>
            You are responsible for Your Content. In particular, you confirm you have a lawful basis to store the personal data of the people you add
            (such as sponsor contacts) and that you will respect their rights. For that data, you are the controller and we are your processor; our
            Privacy Policy explains how we handle it. If you need a written data processing agreement, ask us at {email}.
          </p>
          <p>Do not store special-category or highly sensitive data (for example health or government identification numbers) in the Service.</p>
        </>
      ),
    },
    {
      id: "acceptable-use",
      title: "Acceptable use",
      body: (
        <>
          <p>You agree not to:</p>
          <ul>
            <li>break the law or infringe anyone&apos;s rights, or store content you have no right to use;</li>
            <li>try to access another organization&apos;s data, bypass permissions, probe for vulnerabilities, or interfere with the Service;</li>
            <li>send invitations or other messages to people who do not expect them, or use the Service to send spam;</li>
            <li>upload malware, or automate use of the Service in a way that burdens it beyond normal use;</li>
            <li>resell or white-label the Service without our written agreement.</li>
          </ul>
          <p>
            If you find a security problem, please tell us at {email} rather than exploiting it. We may suspend access that breaks these rules or
            endangers others.
          </p>
        </>
      ),
    },
    {
      id: "plans",
      title: "Plans, limits and fees",
      body: (
        <>
          <p>
            The Service currently runs on the free <strong>Starter</strong> plan. Paid plans are <strong>not yet available for purchase</strong>. They will
            be offered through a payment provider under additional terms shown before you buy, and nothing will be charged without your clear consent.
            Each plan has limits, which we enforce in the Service:
          </p>
          <Table
            caption="Plan limits"
            head={["Plan", "Price", "Members", "Sponsors", "Active projects", "Evidence storage"]}
            rows={ORDER.map((id) => {
              const p = PLANS[id];
              return [p.label, p.monthlyPriceEur === 0 ? "Free" : `€${p.monthlyPriceEur}/month`, n(p.maxMembers), n(p.maxSponsors), n(p.maxActiveProjects), `${(p.maxStorageMb / 1000).toLocaleString("en")} GB`];
            })}
          />
          <p>
            Limits and prices may change; we will give notice of changes that affect you. Features that depend on later releases (projects, agreements,
            deliverables, evidence, reports and AI assistance) are not available yet even where a plan lists a limit for them.
          </p>
        </>
      ),
    },
    {
      id: "ai",
      title: "AI features (planned)",
      body: (
        <p>
          We plan optional AI assistance, such as suggesting deliverables from an agreement you choose to analyze. When released, it will only make
          suggestions that you review and approve; it will never mark work as complete or change contract terms by itself. AI output can be wrong, so
          check it before relying on it. We will update these terms and the Privacy Policy before enabling it.
        </p>
      ),
    },
    {
      id: "availability",
      title: "Availability and support",
      body: (
        <p>
          We work to keep the Service available but do not guarantee uninterrupted or error-free operation, and we may carry out maintenance or change
          features. Keep your own copy of anything you cannot afford to lose. Support is provided on a reasonable-efforts basis at {email}.
        </p>
      ),
    },
    {
      id: "ip",
      title: "Our intellectual property and feedback",
      body: (
        <p>
          The Service, its software, design and the Pledora name belong to us or our licensors. We grant you a limited, non-exclusive,
          non-transferable right to use the Service under these terms. If you send us feedback, we may use it without obligation to you.
        </p>
      ),
    },
    {
      id: "termination",
      title: "Ending your use",
      body: (
        <>
          <p>
            You can stop using the Service at any time. You can ask us to delete your account or your organization&apos;s data by writing to {email}. We may
            suspend or end access if you seriously or repeatedly break these terms, or if required by law, and we will explain why where we can.
          </p>
          <p>
            On request we will give an organization owner an export of its data in a common format. After deletion, data is removed as described in the
            Privacy Policy.
          </p>
        </>
      ),
    },
    {
      id: "liability",
      title: "Warranties and liability",
      body: (
        <>
          <p>
            The Service is provided &quot;as is&quot; and &quot;as available&quot;. To the extent the law allows, we disclaim warranties not expressly stated here, and we
            are not liable for indirect or consequential loss, lost profits or lost data. Our total liability for claims relating to the Service is
            limited to the greater of the fees you paid us in the 12 months before the claim and €100.
          </p>
          <p>
            Nothing in these terms limits liability that cannot be limited by law (for example for death or personal injury caused by negligence, or for
            fraud), or any mandatory rights you have as a consumer.
          </p>
        </>
      ),
    },
    {
      id: "changes",
      title: "Changes to these terms",
      body: (
        <p>
          We may update these terms, for example when we release new features. We will give organization owners reasonable notice (at least 30 days for
          changes that are materially less favorable to you) by email or in the app. If you keep using the Service after a change takes effect, you
          accept it; if you do not, you can stop using the Service and ask us to delete your data.
        </p>
      ),
    },
    {
      id: "law",
      title: "Governing law and disputes",
      body: (
        <p>
          These terms are governed by the laws of <Fill value={l.governingLaw} label="governing law and courts" />, without affecting any mandatory consumer
          protections of the country where you live. Please contact us first at {email} so we can try to resolve any issue informally.
        </p>
      ),
    },
    {
      id: "contact",
      title: "Contact",
      body: <p>{email} · <Fill value={l.operator.address} label="operator address" /></p>,
    },
  ];
}
