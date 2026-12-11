# Data inventory

What personal data Pledora stores today, where, who can see it, and how long it lives. The [Privacy Policy](../frontend/src/components/legal/privacy-content.tsx)
is written from this page. **If you change what is stored, or add a provider, update this file, the Privacy Policy and (if needed) the Terms in the same change.**
`frontend/tests/legal-sync.test.ts` fails when the code starts using an undisclosed provider or browser-storage key.

## Database (PostgreSQL, via Prisma)

| Table | Personal data | Written by | Who can read it (enforced by the backend) | Retention |
| --- | --- | --- | --- | --- |
| `users` | email address (name and avatar fields exist but are not collected yet) | sign-in sync (`GET /v1/me`), invitation accept | the user; co-members see the email in the member list | until account deletion (on request) |
| `organizations` | name, optional description and website (organization data) | create / settings | members | until the organization is deleted |
| `memberships` | user id, role, join date | create org, accept invitation, role changes | members | until removed; deleted with the organization |
| `subscriptions` | plan and status only (no billing data yet; Stripe ids unused) | org creation | members | with the organization |
| `invitations` | invitee email, role, expiry, **SHA-256 hash** of the link token (never the token) | owners | owners | kept with the organization (no automatic cleanup yet) |
| `sponsors` | company details and internal notes (organization content) | owners, administrators | owners, administrators | until deleted by the organization, or with it |
| `sponsor_contacts` | contact name, role, email, phone (organization content; third-party personal data) | owners, administrators | owners, administrators | with the sponsor |
| `activity_logs` | actor id, action, entity ids, **names of changed fields only, never values** | every mutation | owners/administrators via sponsor activity | with the organization; actor link cleared if the user is deleted |

Not yet written by the application (schema only): projects, agreements, sponsorship packages, deliverables, evidence, reports, notifications, Stripe webhook events.

## Browser storage

| Name | Purpose | Lifetime |
| --- | --- | --- |
| `sb-<project>-auth-token` (cookie, set by Supabase) | session | until sign-out / expiry |
| `pledora:theme` (local storage) | theme choice | until cleared or set to System |
| `pledora:current-org` (local storage) | last viewed organization (UI preference only; the server re-checks membership every request) | until cleared |
| `pledora:pending-invitation` (local storage) | invitation code kept while signing in | removed on use, max 1 hour |

## Providers (processors)

| Provider | Status | Data |
| --- | --- | --- |
| Supabase | active | authentication (email, credentials); PostgreSQL hosting |
| Resend | active once configured | invited person's email, organization name, inviter's email (in the message) |
| Hosting for website and API | to be named in `legal.json` (`hostingProviders`) | request metadata (IP, user agent) |
| Stripe | planned, not used | billing details |
| Google Gemini | planned, not used | only text a user submits for analysis |

## Roles under data protection law

- **Account, membership and billing data:** Pledora is the controller.
- **Sponsor records (companies, contacts, notes):** the organization is the controller; Pledora is the processor.

## Known gaps (tracked in the README roadmap)

- No self-service account/organization deletion or data export yet (handled on request; the policy says so).
- No automatic cleanup of expired invitations.
- Log retention is whatever the hosting providers apply; no custom period is set.

## Checklist when a change touches personal data

1. New table/column holding personal data, or a new use of existing data: update the table above and the Privacy Policy "What we collect" table.
2. New third-party service: add it to `PROCESSORS` in `frontend/src/content/legal.ts` (as `active` only once the code calls it) and to the Privacy Policy.
3. New cookie or browser-storage key: add it to `BROWSER_STORAGE` in `legal.ts`.
4. New paid feature, AI feature, or change to plan limits: update the Terms (plans table is generated from `PLANS`).
5. Bump `lastUpdated` in `frontend/src/content/legal.json`.
6. Run the frontend tests (`npm test`), which include the code-to-policy sync checks.
