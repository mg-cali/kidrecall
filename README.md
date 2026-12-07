# KidRecall

KidRecall is a free lookup for official US baby and kids' product recalls. A parent can search a car seat, crib, stroller, toy, or other kids' product and open a plain-language page that links to the government notice.

Recall text comes from public US government sources:

- CPSC product recalls, kept when the notice matches a kids' product (`lib/sources/cpsc.ts`, `lib/classify.ts`)
- NHTSA child car seat campaigns, record type `C` in the bulk file (`lib/sources/nhtsa.ts`)
- CPSC product safety warnings, shown with a badge that they are not recalls (`lib/sources/cpsc-warnings.ts`)

The site is not a CPSC or NHTSA site, and it does not sell products. High and Medium labels are KidRecall's own reading of the hazard wording, not a government rating. There are no accounts. Optional email alerts and a contact form stay closed until the environment variables in `.env.example` are set. The recall pages run without them.

The committed dataset in `data/recalls.json` was last checked **Oct 18, 2026, 9:05 AM PDT** (`checkedOn` `2026-10-18`). It holds 414 records. 413 are published: 338 CPSC recalls, 69 NHTSA child-seat campaigns, and 6 CPSC warnings. One warning, `cpsc-warning-26-770`, is held for review (`isKidProduct: "review"`) and has no public page. The methodology page states that EU, UK, and FDA lists are not covered. This tree does not ingest FDA.

The privacy page labels itself **Draft for review**. That label does not stop the server.

## Screenshots

Screenshots are not included in this repository.

## Tech stack

Versions below are the ones locked in `package-lock.json` on this branch.

| Piece | Version | Role |
| --- | --- | --- |
| Node.js | 20 or newer (`package.json`); CI uses 22 | Runtime |
| Next.js | 16.5.0 | App Router. `scripts/check-versions.mjs` fails below 16.5.0 |
| React / React DOM | 19.3.0 | UI |
| TypeScript | 5.9.3 | Types |
| Tailwind CSS | 4.3.3 | Styles, via `@tailwindcss/turbopack` in `next.config.ts` |
| sharp | 0.35.6 | Direct dependency. The version check fails below 0.35.5 |
| Vitest | 5.0.5 | Unit tests |
| Playwright | 1.64.1 | End-to-end tests |
| Supabase | SQL migrations only | Optional alert storage. The app calls the REST API with `fetch`. There is no `supabase-js` dependency |
| Resend | HTTPS API | Optional mail for alerts and the contact form. There is no Resend SDK |

`vercel.json` schedules `GET /api/cron/alerts` daily at 14:00 UTC. Recall pages do not use a database.

## Architecture

```
public CPSC and NHTSA sources
        │
        ▼
scripts/ingest.ts  ──writes──►  data/recalls.json
        │                       data/ingest-runs.json
        ▼
lib/recalls.ts  ──read on the server──►  App Router pages
```

`npm run ingest` needs no API key. It downloads the CPSC Recalls API (`https://www.saferproducts.gov/RestWebServices/Recall`), warning pages linked from `https://www.cpsc.gov/Recalls`, and NHTSA's public bulk file `FLAT_RCL_POST_2010.zip` plus a per-campaign lookup. Each source runs on its own. If one fails, the others still merge and that source's existing rows stay as they are. Dates are stored as calendar days (`YYYY-MM-DD`). CPSC timestamps keep the first 10 characters. NHTSA's campaign API writes `DD/MM/YYYY` and the bulk file writes `YYYYMMDD`. Those are not passed through a time zone. Column notes for the bulk file are in `lib/sources/nhtsa.ts`.

A page exists only for records with `isKidProduct === true` (`lib/types.ts`). Search is `/recalls` and is `noindex`. Recall, category, and brand routes are server-rendered from the JSON file. `lib/copy.ts` sets `SITE_URL` to `https://kidrecall.com`. Page metadata, `app/sitemap.ts`, and `app/robots.ts` use that constant. Links inside alert emails use `publicSiteUrl()` in `lib/alerts/config.ts`, which prefers `NEXT_PUBLIC_SITE_URL` when it is an `https` origin or `http://localhost` / `http://127.0.0.1`.

`proxy.ts` sets a per-request Content-Security-Policy nonce plus HSTS, `nosniff`, a referrer policy, and `frame-ancestors 'none'`. Alert and alert-API responses are `private, no-store`.

Optional alerts live under `app/alerts` and `app/api/alerts`. A signup stores nothing as active until the person confirms. Tokens for confirm, unsubscribe, and manage links are HMAC-signed in `lib/alerts/tokens.ts`. The manage link expires after 30 days. The database SQL is in `supabase/migrations/`. Row level security is enabled and there is no policy for the public roles. The server uses `SUPABASE_SERVICE_ROLE_KEY` and does not send that key to the browser.

The contact form (`app/contact`, `app/api/contact`) sends mail through Resend and does not store the message. Form-triggered mail shares a daily cap of 60 (`lib/email-budget.ts`). If that cap cannot be read from the database, the contact form does not send. Signup and contact rate limits ignore `X-Forwarded-For` and `X-Real-IP` unless `TRUST_PROXY=1`. On Vercel, `VERCEL=1` is set by the platform and those limits use `x-vercel-forwarded-for` instead.

## Local setup

```bash
npm ci
npm run dev
```

Open http://127.0.0.1:43123

The lookup, search, recall pages, about, methodology, FAQ, disclosures, terms, and the draft privacy page all work with no `.env` file. `/alerts` shows "Alerts coming soon" until the alert variables are set. `/contact` stays on the page and points at `support@kidrecall.com` until `RESEND_API_KEY` is set.

Refresh the dataset from the public sources (no API key):

```bash
npm run ingest
```

Checks:

```bash
npm test
npm run lint
npm run check:versions
npm run build
npm run test:e2e
```

`npm run test:e2e` expects a production build. Playwright starts `npm run start` on port 43123 (`playwright.config.ts`). End-to-end screenshots are written to `test-results/screenshots/`, which is gitignored. `@axe-core/playwright` declares Node.js `>=22.12.0`. CI runs that job on Node 22.

## Optional email alerts and the contact form

Copy the placeholders and fill them only in a gitignored file:

```bash
cp .env.example .env.local
```

| Variable | Required for | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Alerts | Public project URL, `https://…` |
| `SUPABASE_SERVICE_ROLE_KEY` | Alerts | Server only. Never prefix it with `NEXT_PUBLIC_` |
| `RESEND_API_KEY` | Alerts and the contact form | Server only |
| `ALERT_TOKEN_SECRET` | Alerts | Server only, at least 32 characters. Not the cron secret |
| `CRON_SECRET` | `GET /api/cron/alerts` | Server only, at least 16 characters. Sent as `Authorization: Bearer …` |
| `NEXT_PUBLIC_SITE_URL` | No | Links inside alert mail. Defaults to `https://kidrecall.com` |
| `ALERT_POSTAL_ADDRESS` | No | Printed in the alert footer when set. Omitted when empty |
| `TRUST_PROXY` | No | Set to `1` only behind a proxy that overwrites `X-Forwarded-For` and `X-Real-IP`. Otherwise those headers are ignored for rate limits. Vercel sets `VERCEL=1` and the app uses `x-vercel-forwarded-for` |

Leave any of the four alert values empty, or use a token secret shorter than 32 characters, and signup shows "Alerts coming soon". The cron logs and returns without sending. The cron also rejects every request when `CRON_SECRET` is missing or shorter than 16 characters.

Alert mail is from `KidRecall Alerts <alerts@kidrecall.com>`. The contact form writes to `support@kidrecall.com` from `KidRecall <hello@kidrecall.com>`. Those addresses are fixed in `lib/alerts/config.ts` and `lib/contact/topics.ts`.

Before turning the alert variables on, run these files in the Supabase SQL editor, in order:

1. `supabase/migrations/20261016180000_alert_subscriptions.sql`
2. `supabase/migrations/20261016203000_alert_items_and_disclaimer.sql`

The first cron run records recalls already in the file and sends nothing. Later runs email new non-backfill recalls, one digest per subscriber. The same subscription and recall are not emailed twice.

## Daily data refresh

`.github/workflows/data-refresh.yml` runs `npm run ingest` every day at 13:00 UTC, and it can be started by hand. It needs no API keys. If a recall was added, removed, or changed, it opens or updates one pull request from `data/auto-refresh` into `main`. It does not merge and it does not commit to `main`.

The import refuses to save a bad download: empty results, missing fields, NHTSA calendar-day disagreements on more than 5% of campaigns, or a drop of more than 20% in published recalls (`lib/health.ts`). If more than 25 recalls would become eligible for alert emails at once, the job fails and does not open a pull request.

One repository setting is required for that job to open the pull request: **Settings > Actions > General > Workflow permissions**, tick **Allow GitHub Actions to create and approve pull requests**.

## License

The code in this repository is under the MIT license. Copyright 2026 Moshe Goldstein. See `LICENSE`.

These parts are not MIT, and the MIT license does not relicense them:

- `data/recalls.json` and the CPSC and NHTSA excerpts in `tests/fixtures/` (`cpsc-warning-list.html`, `cpsc-warning-page.html`, `cpsc-window.json`, `nhtsa-campaign-24C001000.json`, `nhtsa-flat-excerpt.txt`) are copied from US government notices. Works of the US government are in the public domain.
- Nunito is loaded at build time with `next/font/google` in `app/layout.tsx`. The font files are not in this repository. Nunito is under the SIL Open Font License 1.1, not MIT.
- Direct dependencies that are not MIT: `sharp` and `typescript` and `@playwright/test` are Apache-2.0. `@axe-core/playwright` (and the `axe-core` package it depends on) is MPL-2.0 and is a dev dependency used by the end-to-end tests. It is not copied into the app source. Next.js, React, Tailwind CSS, ESLint, Vitest, and `tsx` are MIT.

No vendored Next.js or Vercel template with a separate license was found in this tree. `AGENTS.md` is the short Next.js agent note that `next dev` writes.
