# API examples

Swagger UI is available at `http://localhost:3001/api/docs` and the machine-readable specification is at `/api/docs-json`. The examples below use synthetic data. Set `CRM_API` to the API address and use your seeded credentials.

## Authentication

```sh
curl -sS "$CRM_API/auth/login" \
  --json "$(jq -n --arg email "$CRM_EMAIL" --arg password "$CRM_PASSWORD" '{email:$email,password:$password}')"
```

Supply the returned `accessToken` in the Authorization header of each protected request. An expired or inactive account receives 401. Record owners are always checked by the server.

## Create and qualify a lead

```sh
curl -sS "$CRM_API/leads" -H "Authorization: Bearer $CRM_TOKEN" \
  --json '{"name":"Morgan Example","email":"morgan@example.test","source":"REFERRAL","priority":"HIGH"}'

curl -sS "$CRM_API/leads?page=1&limit=12&source=REFERRAL&sort=name&direction=asc" \
  -H "Authorization: Bearer $CRM_TOKEN"

curl -sS -X PATCH "$CRM_API/leads/$LEAD_ID" -H "Authorization: Bearer $CRM_TOKEN" \
  --json '{"status":"QUALIFIED"}'

curl -sS "$CRM_API/tasks?view=upcoming" -H "Authorization: Bearer $CRM_TOKEN"
```

The first qualification adds a task for the lead owner. Each paginated response contains `items`, `total`, `page` and `limit`.

## Start and progress a deal

```sh
curl -sS "$CRM_API/deals" -H "Authorization: Bearer $CRM_TOKEN" \
  --json "$(jq -n --arg leadId "$LEAD_ID" '{leadId:$leadId,title:"Demo onboarding",value:2500,expectedCloseDate:"2027-01-15"}')"

curl -sS -X PATCH "$CRM_API/deals/$DEAL_ID/stage" \
  -H "Authorization: Bearer $CRM_TOKEN" --json '{"stage":"IN_DISCUSSION"}'
```

## Dashboard and assistant

```sh
curl -sS "$CRM_API/dashboard?from=2026-12-01&to=2026-12-31" -H "Authorization: Bearer $CRM_TOKEN"
curl -sS -X POST "$CRM_API/leads/$LEAD_ID/ai/summary" -H "Authorization: Bearer $CRM_TOKEN"
curl -sS -X POST "$CRM_API/leads/$LEAD_ID/ai/email-draft" -H "Authorization: Bearer $CRM_TOKEN"
```

Monetary values in API responses are decimal strings. The assistant returns `summary` or `subject` and `body` depending on the endpoint.

## Route reference

| Area | Available routes |
| --- | --- |
| Auth | `POST /auth/login`, `GET /auth/me` |
| Users | `GET/POST /users`, `GET/PATCH /users/:id` |
| Leads | `GET/POST /leads`, `GET/PATCH/DELETE /leads/:id` |
| Companies | `GET/POST /companies`, `GET/PATCH/DELETE /companies/:id` |
| Contacts | `GET/POST /contacts`, `GET/PATCH/DELETE /contacts/:id` |
| Deals | `GET/POST /deals`, `GET/PATCH/DELETE /deals/:id`, `PATCH /deals/:id/stage` |
| Tasks | `GET/POST /tasks`, `GET/PATCH/DELETE /tasks/:id`, `PATCH /tasks/:id/status` |
| Activity | `GET/POST /leads/:id/activities`, `GET/POST /deals/:id/activities` |
| Dashboard | `GET /dashboard` |
| Assistant | `POST /leads/:id/ai/summary`, `POST /leads/:id/ai/email-draft` |

Delete routes archive records and return 204. Errors share a JSON body with `statusCode` and `message`. The message is a string or a list of validation messages.

## CSV, trends, and notifications

- `POST /lead-csv` accepts `{"csv":"name,email,priority\nExample Person,person@example.test,HIGH\n","preview":true}`. The response lists validation messages by record number. Set `preview` to `false` to commit a fully valid file. `GET /lead-csv` downloads CSV and accepts the same search and filters as `GET /leads`.
- `GET /dashboard/trends?from=2026-12-01&to=2026-12-31` returns weekly rows with `week`, `leads`, `wonDeals`, and the decimal string `wonValue`.
- `GET /notifications?page=1&limit=15` returns the signed-in user's notifications and unread count. Use `PATCH /notifications/:id/read` or `PATCH /notifications/read` to mark one or all as read.
- `GET /leads/:id` includes `leadScore` with a score and its contributing factors. `POST /auth/password` accepts `currentPassword` and `newPassword` and ends previously issued sessions on success.
