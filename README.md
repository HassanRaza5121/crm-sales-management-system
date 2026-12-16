# Relay CRM

A CRM for one small sales team. Manage leads, companies, and contacts, move deals through a recorded sales pipeline, and track follow-up work. Administrators see team-wide metrics and manage accounts. Representatives work with their assigned sales records and tasks.

Qualifying a lead schedules one follow-up task for its owner, due in 48 hours. Gemini can summarize a lead and help draft an editable sales email. The application leaves sending to the representative.

## Start here

| Goal | Guide |
| --- | --- |
| Review the assessment on your computer | [Local setup below](#local-setup) · [Walkthrough](docs/DEMO_CHECKLIST.md) |
| Publish your own copy | [Railway or Render deployment](docs/DEPLOYMENT.md) |
| Run automated checks | [Test setup](#verify) |

## Local setup

Use **Git, Node.js 24 with npm, and a running PostgreSQL server with psql**. CI uses PostgreSQL 16. These commands work in Windows PowerShell, macOS Terminal and Linux Bash. The core CRM runs without a hosting account or Gemini key.

### 1. Clone the project

```sh
git clone --branch main https://github.com/HassanRaza5121/crm-sales-management-system.git
cd crm-sales-management-system
```

Open this folder in VS Code with `code .` or **File → Open Folder**. Run the next commands in a terminal at the repository root. Local development uses the two app directories. The root npm scripts target Linux hosting.

### 2. Create a local database

Connect as a PostgreSQL administrator. Substitute your local administrator if it differs from `postgres`. On Linux with peer authentication, use `sudo -u postgres psql` instead.

```sh
psql -h localhost -U postgres -d postgres
```

At the **psql prompt**, run these lines one at a time. The `\password` command asks twice for a new database password. Save it for step 3. Use a fresh database for evaluation.

```sql
CREATE ROLE crm_app LOGIN;
\password crm_app
CREATE DATABASE crm_sales OWNER crm_app;
\q
```

### 3. Configure the backend

Back in the shell, install dependencies and generate three independent random values for the CRM. Keep the output private.

```sh
cd backend
npm ci
node -e "for (const key of ['JWT_SECRET','SEED_ADMIN_PASSWORD','SEED_REP_PASSWORD']) console.log(key+'='+require('node:crypto').randomBytes(32).toString('hex'))"
```

In your editor, copy [backend/.env.example](backend/.env.example) to **backend/.env** on first setup. Paste the three generated lines over their matching blank lines. Fill in these remaining settings, replacing `DB_PASSWORD` with the password for `crm_app`.

```dotenv
DATABASE_URL="postgresql://crm_app:DB_PASSWORD@localhost:5432/crm_sales?schema=public"
SEED_ADMIN_EMAIL=admin@example.test
PORT=3001
FRONTEND_ORIGIN=http://localhost:3000
JWT_EXPIRES_IN=3600
GEMINI_API_KEY=
```

- Percent-encode special characters in the URL password only. For example, `@` becomes `%40`, `#` becomes `%23` and `%` becomes `%25`.
- The JWT secret must be at least 32 bytes. Each login password must be at least 12 characters and at most 72 bytes. Keep these files private and out of Git.
- For live summaries and email drafts, add your own Gemini key to the backend and restart the API. Only use data you can share with the provider.

### 4. Start the API in terminal 1

From `backend/`, run each command after the previous one succeeds.

```sh
npx prisma migrate deploy
npm run db:seed
npm run dev
```

The migration creates tables. Seeding may finish silently. A fresh database gets 100 fictional leads and three accounts. For an empty workspace use `npm run db:seed -- --admin-only` **instead of** the regular seed. Repeating the seed preserves existing passwords and does not clear records.

Leave this terminal running. [API health](http://localhost:3001/health) should return `{"status":"ok"}`. Browse [Swagger](http://localhost:3001/api/docs) or the [OpenAPI specification](http://localhost:3001/api/docs-json).

### 5. Start the frontend in terminal 2

Open a **new terminal at the repository root**.

```sh
cd frontend
npm ci
npm run dev
```

Open **[Relay CRM login](http://localhost:3000/login)**. Use the values from `backend/.env` at the time of the first seed.

| Account | Email | Password |
| --- | --- | --- |
| Administrator | `admin@example.test` or your chosen `SEED_ADMIN_EMAIL` | `SEED_ADMIN_PASSWORD` |
| Representative | `alex@example.test` or `sam@example.test` | `SEED_REP_PASSWORD` |

**Check the full connection.** Sign in as administrator and open Leads. With filters cleared, expect 100 active leads on a fresh sample database. Open a lead, add a note and refresh. The note should still be there. To inspect tables directly, run `npx prisma studio` in a third terminal inside `backend/`.

### Next time

Stop each server with Ctrl+C. Keep PostgreSQL running and use `npm run dev` in each app directory to restart. After pulling updates, run `npm ci` in each app with a changed lockfile and apply pending migrations from `backend/` before starting the API.

### Troubleshooting

| Symptom | What to check |
| --- | --- |
| `psql` is missing | Install PostgreSQL client tools, add the PostgreSQL `bin` folder to PATH and reopen the terminal. |
| Prisma P1000 or P1001 | Try `psql -h localhost -U crm_app -d crm_sales` with the original password. Check the server, port and URL encoding. |
| Database already exists | Use a new database name in both SQL and `DATABASE_URL` to preserve existing work. |
| Login fails | Check API health and the original seeded credentials. Changing the seed values alone does not reset passwords. |
| Browser cannot reach the API | Open `localhost` consistently. For a different UI port update `FRONTEND_ORIGIN` without a trailing slash. For a different API port set `PORT` in `backend/.env` and `NEXT_PUBLIC_API_URL=http://localhost:NEW_PORT` in `frontend/.env.local`. Restart both apps. |
| Next.js warns about multiple lockfiles | The repository and apps have separate lockfiles. Keep them. If Next.js reports Ready, continue to login. |

## Run a sales workspace

Use **Account settings** to replace the initial password. This signs out prior sessions. Administrators can update their sign-in email, provision representatives, and deactivate unused accounts from **Users**. For a real workspace, leave `CRM_SEED_DEMO` unset or set it to `0` on the hosting service. In this mode startup applies migrations and creates an administrator only if the database has none. Previously saved records remain available for review and archival through the CRM.

- **Leads** supports CSV validation, import, and export. Start with the template. Import checks each logical record and commits only if the entire file is valid. Export includes leads matching your filters and permissions.
- **Deals → Board** groups deals by stage. Drag a card to an allowed stage or use its **Move to** control. Moving a deal into Proposal schedules a single follow-up due in three days.
- **Notifications** collects lead assignments and won-deal events. The bell counts unread items, and individual or all items can be marked read.
- **Lead score** explains the points for status, priority, available email and phone, and a linked company. It uses saved CRM fields and recalculates as they change.
- **Weekly sales trends** follows the dashboard date range and shows new leads, won deals, and won value for each UTC week.

## Verify

**Use a disposable test database.** API tests modify data. In an administrator psql session run `CREATE DATABASE crm_sales_test OWNER crm_app;`. Create `backend/.env.test` with just `DATABASE_URL` and `JWT_SECRET`. Use the local URL above with the database name changed to `crm_sales_test` and generate a fresh signing secret. Clear any exported `DATABASE_URL` first because shell variables override env files. Start each block at the repository root.

```sh
cd backend
node --env-file=.env.test node_modules/prisma/build/index.js migrate deploy
npm run lint
npm run typecheck
npm run build
npm test -- --coverage
```

For browser checks use a disposable seeded local installation. Playwright creates and archives records. Stop the frontend dev server before building. Keep the API running.

```sh
cd frontend
npx playwright install chromium
npm run lint
npm run typecheck
npm run build
npm start
```

In a new terminal, choose your shell and enter the seeded administrator credentials when prompted.

**Windows PowerShell**

```powershell
Set-Location frontend
$env:CRM_E2E_EMAIL = Read-Host 'Admin email'
$env:CRM_E2E_PASSWORD = [System.Net.NetworkCredential]::new('', (Read-Host 'Admin password' -AsSecureString)).Password
npm test
Remove-Item Env:CRM_E2E_PASSWORD
```

**Bash**

```bash
cd frontend
read -r -p "Admin email " CRM_E2E_EMAIL
read -r -s -p "Admin password " CRM_E2E_PASSWORD
export CRM_E2E_EMAIL CRM_E2E_PASSWORD
npm test
unset CRM_E2E_PASSWORD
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
