# Deploy Relay CRM

For an assessment on one computer, follow the [local setup](../README.md#local-setup). For a public URL, choose **one** provider below. Check current prices, storage limits, backups and database expiry before provisioning. Hosting may incur charges.

Both configurations run Next.js and NestJS in one Linux service with a separate PostgreSQL database. Only Next.js needs a public domain. It forwards `/crm-api/*` to NestJS on `127.0.0.1:3001`. Keep the service root at the **repository root** so the build can access both applications.

## Before deploying

1. Fork the [repository](https://github.com/HassanRaza5121/crm-sales-management-system) into your GitHub account or use a copy you control. Grant the provider access to that repository and select `main`.
2. Use a new database for each installation. Never point a public evaluation at customer data. Keep credentials in the provider's private environment settings. Never put them in Git or a `NEXT_PUBLIC_*` variable.
3. Choose how to initialize the database. The [startup script](../deploy/start-render.sh) applies migrations and runs one of these modes on each start.

| Purpose | Settings | Result on a new database |
| --- | --- | --- |
| Sales team | Leave `CRM_SEED_DEMO` unset or set it to `0` | One administrator and an empty workspace |
| Assessment | Set `CRM_SEED_DEMO=1` and a private `SEED_REP_PASSWORD` | Administrator, Alex, Sam and 100 fictional leads |

Changing modes keeps existing records. Changing a seed password does not reset an existing login. Keep admin seed settings available across restarts. For a completely clean installation use another database.

## Railway

1. Create a project, add PostgreSQL, then add a service from your GitHub repository. Configure variables before deploying where possible. If the first build starts immediately, redeploy after completing the configuration.
2. In the **app service**, set the variables below. Use Railway's variable reference picker to link the database URL. The example assumes the database service is named `Postgres`.
3. Under networking, generate a public domain for the **app service**. Use the assigned HTTPS origin for `FRONTEND_ORIGIN` with no trailing slash or path.
4. Deploy the changes. [railway.json](../railway.json) selects Railpack, `npm run build`, `npm start` and the `/crm-api/health` check. Leave the public port to Railway.

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` using the database reference |
| `JWT_SECRET` | A fresh random signing secret of at least 32 bytes |
| `SEED_ADMIN_EMAIL` | Your administrator email, distinct from Alex and Sam |
| `SEED_ADMIN_PASSWORD` | A new private password of at least 12 characters and at most 72 bytes |
| `FRONTEND_ORIGIN` | Your public origin, such as `https://your-service.up.railway.app` |
| `GEMINI_API_KEY` | Optional backend key for live AI requests |

For each secret or password, run this locally once and save the different outputs privately. Use the same password length rules for the optional representative password.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

## Render

1. In Render choose **New → Blueprint**, connect the repository and select [render.yaml](../render.yaml) on `main`. Review the proposed web service and PostgreSQL database. The file requests free plans. Check the current database expiry and upgrade or export before expiry.
2. Enter `SEED_ADMIN_EMAIL` and your own `GEMINI_API_KEY` when prompted. The Blueprint requests the key even though the core CRM can run without AI. Railway supports omitting it.
3. Apply the Blueprint. Render links the database, generates `JWT_SECRET` and `SEED_ADMIN_PASSWORD`, and supplies the service URL. Retrieve the initial password privately from the web service environment.
4. To load evaluation data, add the two assessment settings above to the web service and redeploy. For a custom domain set `FRONTEND_ORIGIN` to its exact HTTPS origin.

## Verify the deployment

- Open `https://YOUR-DOMAIN/crm-api/health` and expect `{"status":"ok"}`. This checks the public proxy and API.
- Open `https://YOUR-DOMAIN/login` with the initial administrator credentials. Check **Leads** against the selected mode. Create a test lead, refresh and verify it persists. Archive the test lead afterwards.
- Change the initial password under **Account settings**. For a real team, create individual accounts under **Users**. Keep admin credentials private.
- For later releases, back up the database before applying schema changes. Check migration logs and repeat the health and login checks. Rolling back code does not undo database migrations.

## If startup fails

| Symptom | First check |
| --- | --- |
| Migration fails | Confirm the app references the right PostgreSQL service and the database role can create tables. Inspect the first Prisma error before retrying. |
| Seed exits | Check both admin variables, password lengths and the representative password if sample data is enabled. |
| Health check fails | Confirm the path is `/crm-api/health`. Check that both processes started and that the provider routes traffic to Next.js. |
| Browser calls localhost | Rebuild from the repository root. The hosting configuration sets `CRM_API_ORIGIN=http://127.0.0.1:3001` during build and startup. Remove local frontend API overrides. |
