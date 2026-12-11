# Backend API (v1)

All routes except `/health` require `Authorization: Bearer <Supabase access token>`.
Errors are JSON: `{ "error": "<code>" }` with `unauthorized` (401), `forbidden` (403), `not_found` (404),
`validation_error` (400, with `issues`), `last_owner` (409), `already_member` (409), `plan_limit` (402), `invalid_invitation` (404), `invitation_email_mismatch` (403), `duplicate_sponsor` (409), `sponsor_has_agreements` (409), `request_error` (other 4xx, including 429), `internal_error` (500).

| Method & path | Who | Description |
| --- | --- | --- |
| `GET /health` | public | Liveness check |
| `GET /v1/me` | signed in | Syncs the user into the database; returns `{ id, email, organizations }` |
| `POST /v1/organizations` | signed in | Body `{ name }` (2-100 chars). Caller becomes OWNER; Starter subscription created. Rate limited (10/min/client) |
| `GET /v1/organizations` | signed in | Organizations you belong to, with your role |
| `GET /v1/organizations/:orgId` | member | Organization details and your role |
| `PATCH /v1/organizations/:orgId` | owner | Body: any of `name`, `description` (nullable), `website` (nullable http(s) URL) |
| `GET /v1/organizations/:orgId/members` | member | Members with role and join date |
| `PATCH /v1/organizations/:orgId/members/:userId` | owner | Body `{ role: OWNER | ADMIN | MEMBER }`. 409 if it would remove the last owner |
| `DELETE /v1/organizations/:orgId/members/:userId` | owner, or yourself | Remove a member / leave. 409 if it would remove the last owner |
| `POST /v1/organizations/:orgId/invitations` | owner | Body `{ email, role: ADMIN \| MEMBER }`. Emails a single-use link valid 7 days; returns `{ invitation, emailSent }` (never the token). Re-inviting the same email replaces the earlier invitation. 409 if already a member, 402 if the plan's member limit (members + pending invitations) is reached. Owners cannot be created by invitation: promote a member instead |
| `GET /v1/organizations/:orgId/invitations` | owner | Pending, unexpired invitations (no token data) |
| `DELETE /v1/organizations/:orgId/invitations/:invitationId` | owner | Revoke a pending invitation |
| `POST /v1/invitations/accept` | signed in | Body `{ token }`. Your account email must match the invited email (403 otherwise, and the token is not consumed). Single use; an existing membership is never downgraded |

The invitation link looks like `<FRONTEND_URL>/invitations/accept#token=<token>`. The token is in the URL fragment so it is never sent to a
server or written to access logs; the frontend reads it and POSTs it to `/v1/invitations/accept`. Only the SHA-256 hash is stored.

Non-members always receive 404 for `/v1/organizations/:orgId/**`. Unknown body fields are rejected (400).
The general limit is 120 requests/minute/client; invitation creation and acceptance are limited to 20/minute/client.

## Sponsors (owners and administrators only)

Plain members receive 403 on every sponsor route (sponsors hold commercial contacts and internal notes). Non-members
receive 404. All routes are under `/v1/organizations/:orgId/sponsors`.

| Method & path | Description |
| --- | --- |
| `GET /` | List. Query: `q` (matches company, industry, email, and contact name/email; case-insensitive; `%` and `_` are literal), `status` (`PROSPECT\|ACTIVE\|PAUSED\|FORMER`), `sort` (`companyName\|status\|createdAt\|updatedAt`), `order` (`asc\|desc`), `page`, `pageSize` (1-100, default 25). Returns `{ sponsors, total, page, pageSize }` with contact count and primary contact per row |
| `POST /` | Create. Body: `companyName` (required, 1-120) plus optional `industry`, `website` (http/https), `description`, `email`, `phone`, `address`, `internalNotes`, `status` (default `PROSPECT`). Empty strings clear a field. 409 if the name exists in the organization (case-insensitive); 402 when the plan's sponsor limit is reached |
| `GET /:sponsorId` | Detail with contacts (primary first) |
| `PATCH /:sponsorId` | Partial update (at least one field) |
| `DELETE /:sponsorId` | Delete; 409 `sponsor_has_agreements` if it has agreements |
| `GET /:sponsorId/activity` | Last 50 audit entries for the sponsor (action, actor email, time) |
| `POST /:sponsorId/contacts` | Body: `name` (required) plus optional `role`, `email`, `phone`, `isPrimary`. The first contact becomes primary automatically; setting `isPrimary` unsets the previous primary |
| `PATCH /:sponsorId/contacts/:contactId` | Partial update |
| `DELETE /:sponsorId/contacts/:contactId` | Remove a contact |

Unknown body fields are rejected (400). The audit log records which fields changed but never their values.
