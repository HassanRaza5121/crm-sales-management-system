# Relay CRM

A CRM for one small sales team. Manage leads, companies, and contacts, move deals through a recorded sales pipeline, and track follow-up work. Administrators see team-wide metrics and manage accounts. Representatives work with their assigned sales records and tasks.

Qualifying a lead schedules one follow-up task for its owner, due in 48 hours. Gemini can summarize a lead and help draft an editable sales email. The application leaves sending to the representative.

## Prerequisites

- Node.js 22 or newer and npm
- PostgreSQL 14 or newer with a database for the application and a separate database for integration tests
- A Google Gemini API key for live assistant requests

## Start the API

Run the following from the repository root.

```sh
cd backend
npm ci
cp .env.example .env
```

Set the values in `backend/.env`.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL URL for the CRM database |
| `JWT_SECRET` | Signing secret of at least 32 bytes, generated locally |
| `JWT_EXPIRES_IN` | Optional token lifetime in seconds, defaults to 3,600 |
| `GEMINI_API_KEY` | Enables live assistant requests |
| `PORT` | Optional API port, defaults to 3001 |
| `FRONTEND_ORIGIN` | Optional exact browser origin, defaults to `http://localhost:3000` |
| `SEED_ADMIN_EMAIL` | Email address for the seeded administrator |
| `SEED_ADMIN_PASSWORD` | Password you choose for the seeded administrator |
| `SEED_REP_PASSWORD` | Password you choose for the two synthetic representatives |

Use at least 12 characters and at most 72 bytes for seed passwords. If OpenSSL is available, `openssl rand -hex 32` produces a suitable JWT secret.

```sh
npx prisma migrate deploy
npm run db:seed
npm run build
npm start
```

The default API address is `http://localhost:3001`. Open `/api/docs` for Swagger, `/api/docs-json` for the specification, or `/health` for the HTTP health endpoint. On Node.js 24 with an HTTPS proxy configured, start with `NODE_USE_ENV_PROXY=1 npm start`.

## Start the frontend

From the repository root, open a second terminal.

```sh
cd frontend
npm ci
npm run dev
```

Open `http://localhost:3000`. Sign in as the administrator using the email and password you set when seeding, or as `alex@example.test` or `sam@example.test` with `SEED_REP_PASSWORD`. On a fresh demo database the seed creates 100 active leads, including two starter leads, with related contacts, companies, activities, deals and tasks. The additional sample runs once, so later seed runs preserve edits and archives. Admin-only initialization skips the sample. Existing account passwords are preserved on subsequent seed runs.

The browser defaults to `http://localhost:3001` for API calls. To change it, set `NEXT_PUBLIC_API_URL` in `frontend/.env.local` and use the matching frontend origin in the backend configuration. For a production-mode local build, run `npm run build` and `npm start` from `frontend/`.

If the host exposes only the frontend, set `CRM_API_ORIGIN` to the NestJS service's reachable origin in the Next.js build and runtime environments. Next.js forwards browser requests under `/crm-api` to that service. Keep the database URL, JWT signing secret, and Gemini key in the NestJS environment.

## Render deployment

The root `render.yaml` defines one Node.js web service and one PostgreSQL database. When creating the Blueprint, supply `SEED_ADMIN_EMAIL` and `GEMINI_API_KEY` in Render. Render generates the administrator password and JWT signing secret. Retrieve the initial password from the service's private environment settings. The startup script applies pending migrations and provisions the administrator without loading local demo records. The Blueprint uses the free plans. Render's free PostgreSQL databases expire after 30 days.

## Run a sales workspace

Use **Account settings** to replace the initial password. This signs out prior sessions. Administrators can update their sign-in email, provision representatives, and deactivate unused accounts from **Users**. For a real workspace, leave `CRM_SEED_DEMO` unset or set it to `0` on the hosting service. In this mode startup applies migrations and creates an administrator only if the database has none. Previously saved records remain available for review and archival through the CRM.

- **Leads** supports CSV validation, import, and export. Start with the template. Import checks each logical record and commits only if the entire file is valid. Export includes leads matching your filters and permissions.
- **Deals → Board** groups deals by stage. Drag a card to an allowed stage or use its **Move to** control. Moving a deal into Proposal schedules a single follow-up due in three days.
- **Notifications** collects lead assignments and won-deal events. The bell counts unread items, and individual or all items can be marked read.
- **Lead score** explains the points for status, priority, available email and phone, and a linked company. It uses saved CRM fields and recalculates as they change.
- **Weekly sales trends** follows the dashboard date range and shows new leads, won deals, and won value for each UTC week.

## Verify

Create `backend/.env.test` with a separate migrated database URL and a distinct test-only `JWT_SECRET`.

```sh
cd backend
node --env-file=.env.test node_modules/prisma/build/index.js migrate deploy
npm run lint
npm run typecheck
npm run build
npm test -- --coverage
```

Run the browser checks with the frontend and a seeded demo API running. Use the administrator credentials chosen for that demo database. Browser checks create and archive synthetic records there.

```sh
cd frontend
npx playwright install chromium
npm run lint
npm run typecheck
npm run build
CRM_E2E_EMAIL="your-seed-admin-email" CRM_E2E_PASSWORD="your-seed-admin-password" npm test
```

Set `CRM_E2E_CHROMIUM` to use an installed Chromium binary or `CRM_E2E_URL` to test a different frontend URL. Automated assistant tests use mocked credentials and responses. The [demo walkthrough](docs/DEMO_CHECKLIST.md) covers live inference and the main CRM journey.

## Repository guide

- `backend/` holds the NestJS API, Prisma schema, migrations, seed and integration tests.
- `frontend/` holds the Next.js App Router UI and Playwright tests.
- [Database relationships](docs/ERD.md)
- [API examples](docs/API_EXAMPLES.md)
- [Design decisions](docs/DECISIONS.md)
- [Assessment](docs/ASSESSMENT.md)
- [Interview notes](docs/INTERVIEW_NOTES.md)

## Scope

Each installation serves one sales team and displays values in USD. The won-revenue range uses UTC calendar dates. The local demo uses short-lived bearer tokens stored in the browser tab and in-process rate limits. Gemini inference depends on network access, provider availability and the project's quota.

## Development workflow

See the [contribution guide](CONTRIBUTING.md) for the directory map, branch workflow and review checks. The [changelog](CHANGELOG.md) tracks releases.
