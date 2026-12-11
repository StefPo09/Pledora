import Link from "next/link";
import { BROWSER_STORAGE, PROCESSORS, type LegalConfig } from "@/content/legal";
import { Fill, Table, type LegalSection } from "./legal-page";

export function privacySections(l: LegalConfig): LegalSection[] {
  const active = PROCESSORS.filter((p) => p.status === "active");
  const planned = PROCESSORS.filter((p) => p.status === "planned");
  const email = <Fill value={l.operator.contactEmail} label="contact email" />;

  return [
    {
      id: "who-we-are",
      title: "Who we are and what this covers",
      body: (
        <>
          <p>
            Pledora is a sponsorship and partnership management service for student organizations, NGOs, clubs, event organizers and agencies.
            It is operated by <Fill value={l.operator.name} label="operator name" />, <Fill value={l.operator.address} label="operator address" />{" "}
            (&quot;we&quot;, &quot;us&quot;). You can reach us at {email}.
          </p>
          <p>
            This policy explains what personal data we process when you visit our website or use the Pledora application, why, who we share it
            with, how long we keep it, and what rights you have. Pledora is an early-stage product; this policy describes how it works today,
            and we update it whenever that changes (see &quot;Changes&quot;).
          </p>
        </>
      ),
    },
    {
      id: "roles",
      title: "Our role: controller and processor",
      body: (
        <>
          <p>
            <strong>For your account and your organization&apos;s membership data, we are the controller.</strong> We decide why and how that data is
            used to run the service.
          </p>
          <p>
            <strong>For the sponsor records an organization enters</strong> (companies, contact people, internal notes), the{" "}
            <strong>organization is the controller</strong> and we are its <strong>processor</strong>. We process that content only to provide the
            service and on the organization&apos;s instructions. Organizations are responsible for having a lawful basis to store their sponsors&apos;
            contacts. If you are a contact at a sponsor and want to see, correct or delete your details, please contact the organization that
            holds them; we will help them respond.
          </p>
        </>
      ),
    },
    {
      id: "data",
      title: "What we collect, why, and for how long",
      body: (
        <>
          <Table
            caption="Personal data we process"
            head={["Data", "What it includes", "Why, and legal basis", "How long"]}
            rows={[
              ["Account", "Your email address and sign-in credentials. Passwords are handled by our authentication provider (Supabase); we never receive or store your plain password.", "To create and secure your account, sign you in, and send verification and password-reset emails. Contract.", "While your account exists; deleted on request."],
              ["Organizations and membership", "Organization name, optional description and website, your role (owner, administrator or member), when you joined, and the plan.", "To run the service for your organization and enforce who can do what. Contract.", "While the organization exists."],
              ["Invitations", "The invited person's email address, the role offered, expiry, and a one-way hash of the invitation link (we never store the link itself).", "So owners can invite colleagues. Contract, and the legitimate interests of the inviting organization and of us in delivering an invitation that was requested.", "Kept with the organization's records. We do not yet delete expired invitations automatically; you can ask us to."],
              ["Sponsor records (organization content)", "Company details, internal notes, and contact people: name, role, email address and phone number.", "To provide the sponsor CRM. We act as processor for the organization (see above).", "Until the organization deletes it, or the organization is deleted."],
              ["Activity history", "Which member did what (for example \"sponsor updated\"), when, and the names of the fields changed. It does not record the values.", "Accountability, security and support. Legitimate interests.", "With the organization's records."],
              ["Technical and security data", "IP address, browser type, requested page, time and error details in server logs and at our providers; counters used to limit abusive request rates. Sign-in tokens and cookies are removed from our application logs.", "To keep the service secure, prevent abuse and fix faults. Legitimate interests.", "Only as long as needed for these purposes, and as set by the relevant provider."],
              ["Emails we send", "Verification and password-reset messages (sent via Supabase) and invitations (sent via Resend).", "To deliver what you or your organization asked for. Contract and legitimate interests.", "Delivery logs are kept by the email providers."],
            ]}
          />
          <p>
            We do not run advertising, behavioural tracking or analytics tools, and we do not sell personal data. We do not use your data to
            train AI models.
          </p>
          <p>
            Where we rely on legitimate interests you may object (see &quot;Your rights&quot;). We never knowingly ask for sensitive categories of
            data; please do not put them in free-text fields such as notes.
          </p>
        </>
      ),
    },
    {
      id: "sharing",
      title: "Who we share data with",
      body: (
        <>
          <p>We use the following service providers (&quot;processors&quot;) to run Pledora. They may only use the data to provide their service to us.</p>
          <Table
            caption="Service providers in use"
            head={["Provider", "What they do", "Data involved"]}
            rows={active.map((p) => [p.name, p.does, p.data])}
          />
          <p>
            We also use hosting providers to run the website and the application servers: <Fill value={l.hostingProviders} label="hosting providers" />.
          </p>
          <p>
            <strong>Planned, not yet active.</strong> The features below are not available today and no data is sent to these providers. We will
            update this policy before switching them on:
          </p>
          <ul>
            {planned.map((p) => (
              <li key={p.id}><strong>{p.name}</strong>: {p.does}</li>
            ))}
          </ul>
          <p>
            Within an organization, other members can see what their role allows (for example, owners and administrators can see sponsor records).
            We may also disclose data where the law requires it, or to protect our rights or the safety of others.
          </p>
        </>
      ),
    },
    {
      id: "transfers",
      title: "International transfers",
      body: (
        <p>
          Our providers may process data in countries outside the European Economic Area. Where they do, we rely on appropriate safeguards, such
          as the European Commission&apos;s standard contractual clauses or an adequacy decision, as applicable to each provider.
        </p>
      ),
    },
    {
      id: "retention",
      title: "How long we keep data",
      body: (
        <>
          <p>
            We keep data for as long as your account or your organization&apos;s workspace exists, and delete it on request (see below). When an
            organization is deleted, its members, sponsors, contacts, invitations and activity history are deleted with it. When a person is removed
            from an organization, their activity entries remain with the organization but are no longer linked to their profile.
          </p>
          <p>
            Self-service account and organization deletion and data export are not available in the app yet. Until they are, write to us at {email}{" "}
            and we will act on your request without undue delay.
          </p>
        </>
      ),
    },
    {
      id: "rights",
      title: "Your rights",
      body: (
        <>
          <p>Under data protection law (including the GDPR, where it applies to you) you can ask us to:</p>
          <ul>
            <li>give you access to the personal data we hold about you;</li>
            <li>correct data that is wrong or incomplete;</li>
            <li>delete your data, or restrict how we use it;</li>
            <li>give you your data in a portable format;</li>
            <li>stop processing it where we rely on legitimate interests (you may object).</li>
          </ul>
          <p>
            To exercise a right, contact us at {email}. We may need to confirm your identity first. If your data is in an organization&apos;s sponsor
            records, we may refer you to that organization, which is the controller.
          </p>
          <p>
            You also have the right to complain to a data protection authority, for example <Fill value={l.supervisoryAuthority} label="supervisory authority" />{" "}
            or the authority in the country where you live or work.
          </p>
        </>
      ),
    },
    {
      id: "security",
      title: "How we protect data",
      body: (
        <>
          <p>We use technical and organizational measures appropriate to the risk. In the application today these include:</p>
          <ul>
            <li>every request is authenticated, and what you can see or do depends on your role in the specific organization, checked on our servers;</li>
            <li>organizations are isolated from each other: data from another organization is never returned;</li>
            <li>invitation links are single-use, expire after 7 days and are stored only as one-way hashes;</li>
            <li>sign-in tokens and cookies are redacted from application logs, and requests are rate-limited;</li>
            <li>the activity history records changes without recording the sensitive values.</li>
          </ul>
          <p>No system is perfectly secure. If a breach affects your data we will notify you and the authorities as the law requires.</p>
        </>
      ),
    },
    {
      id: "cookies",
      title: "Cookies and browser storage",
      body: (
        <>
          <p>
            Pledora uses only what is needed to sign you in and to remember choices you make. We do not use advertising or analytics cookies, so
            there is no cookie banner to dismiss.
          </p>
          <Table
            caption="Cookies and local storage"
            head={["Name", "Type", "Purpose", "Lifetime"]}
            rows={BROWSER_STORAGE.map((s) => [<code key="k">{s.key}</code>, s.kind, s.purpose, s.lifetime])}
          />
        </>
      ),
    },
    {
      id: "children",
      title: "Children",
      body: <p>Pledora is intended for people aged 18 and over (or who can legally enter into a contract). We do not knowingly collect data from children. If you believe a child has given us data, contact us and we will delete it.</p>,
    },
    {
      id: "changes",
      title: "Changes to this policy",
      body: (
        <p>
          We will update this policy when the way we process data changes, for example before we enable a feature listed above as planned. The
          date at the top shows the latest version. For material changes we will notify organization owners by email or in the app before they
          take effect. See also our <Link href="/terms">Terms of Service</Link>.
        </p>
      ),
    },
    {
      id: "contact",
      title: "Contact",
      body: (
        <p>
          Questions or requests about privacy: {email}. Postal address: <Fill value={l.operator.address} label="operator address" />.
        </p>
      ),
    },
  ];
}
