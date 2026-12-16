# Decisions

## Application and infrastructure

A monorepo keeps the Next.js frontend and NestJS API on one revision. Separate deployable services and separate repositories would add coordination for a single sales team.

Prisma supplies typed PostgreSQL queries and checked-in migrations. The assessment fixes this choice over alternative ORMs. The API runs as a modular monolith without Redis, Docker or a separate worker.

Gemini is called through a provider interface on the backend. The contract can be tested without consuming provider quota.

Lead qualification schedules one follow-up using a database uniqueness constraint and the same transaction as the status change. A queue would create an additional failure boundary for this synchronous rule.

## Sessions and account access

Short-lived bearer tokens identify the account by ID. The API checks its current role and active status on every request, so deactivation takes effect even for tokens already issued. Logout removes the token on the client. Tokens expire independently and individual tokens have no server-side revocation list. Only administrators provision representatives, and the seeded administrator cannot be deactivated through the API.

## Lead ownership

Representatives create leads assigned to themselves and may read, edit and archive their own leads. Administrators can assign any active account. An inaccessible record returns 404, preventing callers from confirming another representative's lead exists. List ownership is injected independently of client filters.

## Directory permissions

Administrators create and archive shared companies and contacts. Representatives can view and edit records linked to their own active leads or deals, including the company of a linked contact. Related lists apply the same record scope. A company and a contact may be independently associated with a sale, which supports third-party contacts. New links require active, accessible targets.

## Deal stages

Open deals advance one stage at a time or move directly to Lost. Only an administrator can reopen Won or Lost, which resets the deal to New Opportunity. A repeated request for the current stage succeeds without adding a history row. Updating the stage and inserting its history share a transaction. The API returns a conflict if another change wins the write race.

## Follow-up access and time

Tasks belong to their assignee and can link to multiple CRM records. Each new link must be visible to the person saving it. Administrators can assign work across the team without transferring ownership of the linked sales record. The current instant separates overdue pending tasks from upcoming tasks. Notes inherit read and write access from their parent lead or deal.

## Dashboard aggregation

The selected date range applies to won value using the current `wonAt` of a non-archived won deal. Dates are inclusive UTC calendar days and default to the last 30 dates, including today. Reopening a deal removes it from won value. The API returns decimal totals as strings and aggregates metrics inside one repeatable-read database transaction. Representatives receive only their own metrics.

## Assistant context and provider

Gemini 3.5 Flash-Lite is the backend default. Each request sends the lead's first name, linked company name, status, source, priority and up to 1,600 characters of the saved lead note. Dedicated email and phone fields are excluded. The same values and common email or phone patterns are redacted from included text. Free text can still contain personal information, so use synthetic data for assessment demos. Structured replies are checked for required strings and length. Provider requests have a 12-second timeout. Assistant output is returned to the caller without writes or email delivery.

## Qualification follow-up

The first qualification creates a task for the owner at the time of the transition, due 48 hours later. Initial creation as Qualified also triggers it. Lead writes and scheduling share one transaction. PostgreSQL enforces one automated task per lead, even after requalification or task archival. Serialization conflicts retry up to three times.

## API boundary

Browser CORS permits the configured frontend origin. Authentication and ownership checks still apply to every protected request. Login and assistant endpoints have tighter per-process rate limits. Protected responses use no-store, client errors share one shape, and database and provider internals stay out of client responses.

## Browser session

The frontend stores the short-lived token in sessionStorage and restores the account through `/auth/me`. Reloads can restore a tab's session. A temporary session check failure keeps the token and offers a retry. Signing out clears the local token. A 401 for the current token clears that token and redirects protected pages to sign-in, where a validated same-origin workspace URL can be restored. Scripts running on the same origin can read sessionStorage. The app renders user content as text and keeps authorization in the API.

## Currency display

The demo displays all estimated and aggregate deal values in USD. The database stores fixed-precision amounts. The single-workspace brief has no currency conversion requirement.

## Prisma CLI dependency patches

The release pins patched `deepmerge-ts` and `effect` versions only under `@prisma/config`. This addresses the production dependency audit while preserving the Prisma 6 schema and generated client. Release verification exercises a fresh install, client generation, migrations and seeding with those overrides.

## Workspace improvements

- CSV interchange targets leads. Imports assign rows to the signed-in account and reject duplicate emails in the file or among that account's active leads. Validation previews are read-only, and importing revalidates the file inside a serializable transaction. Exports apply the current lead filters, include all matching rows up to 5,000, and prefix spreadsheet formula-like cells with an apostrophe.
- The board lives at `/deals/board` and calls the existing stage endpoint, so its drag and stage selection controls use the same authorization and transition rules as deal detail.
- Qualification and proposal follow-up tasks are keyed per lead or deal and are written in the same transaction as the triggering change. Proposal follow-ups are due after 72 hours. In-app notifications are scoped to the recipient. Lead assignments to another user and each transition into Won generate a notification.
- The 100-point lead score consists of status (up to 50), priority (up to 25), email (10), phone (10), and linked company (5). Lost leads score zero. The score is a prioritization aid computed from current fields.
- Weekly reporting uses Monday UTC boundaries, counts current non-archived leads created in the selected range, and reports non-archived Won deals by current `wonAt`. The trend endpoint accepts up to 366 calendar days.
- An authenticated password change verifies the current password and increments the account's session version. Old JWTs lacking a version remain compatible at version zero. Once the password changes, previous tokens no longer work.
