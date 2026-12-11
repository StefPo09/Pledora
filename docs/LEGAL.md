# Legal documents: how they are kept up to date

Pledora ships a **Privacy Policy** (`/privacy`) and **Terms of Service** (`/terms`). They are written to describe what the
product really does today, and to say plainly what is planned but not yet active.

> **These are drafts, not legal advice.** They have not been reviewed by a lawyer. Have a qualified lawyer review them
> (and the controller/processor wording, liability cap, and governing law) before any public launch.

## Where things live

| What | Where |
| --- | --- |
| Operator facts (name, address, contact email, governing law, supervisory authority, hosting providers) and the "last updated" date | `frontend/src/content/legal.json` |
| Provider registry (active vs planned) and browser-storage disclosures | `frontend/src/content/legal.ts` |
| Privacy Policy text | `frontend/src/components/legal/privacy-content.tsx` |
| Terms text (its plans table is generated from the real plan limits) | `frontend/src/components/legal/terms-content.tsx` |
| What data is stored where | `docs/DATA_INVENTORY.md` |

## Gaps are visible, never invented

Anything only the operator can supply is `null` in `legal.json`. Until it is filled in, both pages show a **"Draft: not yet final"**
notice and highlight each gap inline as `[... : to be completed]`. No value is ever made up. The same notice stays while
`legalReviewComplete` is `false`.

## Before launch

```bash
cd frontend
npm run check:legal     # exits 1 and lists everything still missing
```

Fill in `legal.json`, have the texts reviewed, then set `legalReviewComplete` to `true`. The command passes only when
every field is filled and the review flag is set.

## Keeping the text honest as the code changes

`frontend/tests/legal-sync.test.ts` fails the test run when:

- the code calls a provider the policy lists as "planned" (for example Stripe or Gemini), or the policy lists one as active that nothing uses;
- the app uses a `pledora:*` browser-storage key, cookie, `sessionStorage` or IndexedDB that is not disclosed;
- `npm run check:legal` and the app disagree about what is missing.

When one fails, update `legal.ts`, the policy/terms text and `docs/DATA_INVENTORY.md` together, bump `lastUpdated`, and
(for material changes) notify organization owners as the documents promise.

## Open items that need a human decision

- Operator identity, contact email, postal address, governing law and courts, supervisory authority.
- Hosting providers (named once chosen).
- A data processing agreement template for organizations that ask for one.
- Self-service account/organization deletion and export (the policy currently says these are handled on request).
- Lawyer review.
