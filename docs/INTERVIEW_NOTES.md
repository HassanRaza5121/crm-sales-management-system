# Interview notes

## Phase 1 · Repository foundation

The repository documents the scope, workflow and technical decisions before implementation.

- Why a monorepo? One revision captures the API, frontend and setup instructions.
- Why a modular monolith? The team gets clear feature boundaries inside a single deployable API.
- Why use a database constraint for automation? It enforces uniqueness even when two requests race.

## Phase 2 · Backend foundation and database

- Why use a decimal for deal value? It preserves two decimal places through database aggregation.
- Why enforce valid activity parents in PostgreSQL? The constraint also protects writes outside the HTTP API.
- Why redact unexpected exceptions? The client needs a stable error shape, while database internals and configuration belong outside the response.

## Phase 3 · Authentication and users

- Why look up the user after verifying the JWT? An account can be deactivated before the token expires.
- What happens when a login fails? The API returns the same message for an incorrect password, missing account or inactive account.
- How is the password protected? bcrypt hashes it, and the Prisma public projection excludes the hash.

## Phase 4 · Lead management

- Why apply ownership in the update query? The write checks access even if someone reassigns the lead after a prior read.
- Why use a stable secondary sort? Pagination needs a consistent ordering when records share the primary sort value.
- Why archive leads? Related sales records remain available for audit.

## Phase 5 · Companies and contacts

- How does a representative gain directory access? A current relationship from one of their active leads or deals grants access.
- Why scope related lists separately? A shared company can refer to leads owned by multiple representatives.
- How can a contact be unlinked? An explicit null clears the company link, while an omitted field preserves it.

## Phase 6 · Deal pipeline

- Why do stage changes have their own endpoint? The server can apply pipeline rules and enforce the audit transaction.
- How are concurrent changes handled? The update compares the previous stage and modification timestamp before recording history.
- What happens when an administrator reopens a won deal? The current win timestamp clears and the previous transition remains in history.

## Phase 7 · Follow-up work

- Why compute overdue at query time? A task becomes overdue as time passes, with no background job needed.
- How does note access work? The parent is checked against the caller's sales scope before operations.
- Why keep task links after archival? The original follow-up context remains present in the database.

## Phase 8 · Dashboard

- Why use group-by and aggregate queries? PostgreSQL can compute counts and sums without transferring individual records.
- Why use an exclusive upper timestamp? Every instant on the inclusive final calendar day is included.
- Does an administrator's total equal the sum of the representatives? It can also include administrator-owned records.

## Phase 9 · Assistant

- What information goes to Gemini? A minimized lead context without the dedicated contact fields.
- How does the rest of the app behave when Gemini fails? The assistant route returns a stable error while ordinary CRM operations remain available.
- Why require structured output? The UI needs predictable fields for the summary and editable draft, regardless of model output.

## Phase 10 · Qualification automation

- How do concurrent qualifications avoid duplicates? PostgreSQL rejects duplicate automation keys, and the lead transaction retries serialization conflicts.
- What happens if task creation fails? The transaction rolls back the lead status change.
- Why keep the key after task archival? A later qualification of the same lead should not recreate the original task.

## Phase 11 · Backend verification

- What does CORS protect? It constrains browser cross-origin reads. Backend guards still decide access.
- What happens to malformed requests? The API returns a consistent client error and omits parser or database details.
- How did you test the provider boundary? Mocked transport tests checked that invalid responses, rate limits and timeouts had stable outcomes. Synthetic live requests exercised both real actions.

## Phase 12 · Frontend foundation

- How does a private page handle a direct visit? The workspace waits for the session check before rendering protected content and sends unauthenticated users to sign-in.
- Where does the browser store the token? In sessionStorage, limited to the browser tab's session lifecycle.
- Why check the session after reload? The backend may have rejected an expired token or deactivated the account.

## Phase 13 · CRM screens

- Why debounce list search? It keeps typing responsive and limits requests while the user is entering a term.
- Why show API errors by the form? Users can correct validation errors without leaving the current record.
- How does list pagination work? The frontend sends the selected page, filters and ordering to the API, which returns records and a matching count.

## Phase 14 · Pipeline and reporting screens

- How does the UI handle an invalid deal transition? The API rejects it and the stage form shows the response without altering the history.
- What happens when a task completes? The UI refreshes from persisted status and pending-only views omit the task.
- What differs between the admin and representative dashboards? The API scopes the metrics and sends the per-representative table only for administrators.

## Phase 15 · Assistant interface

- Where does a draft live? In the browser view so a representative can edit and copy it.
- How do people know a request is running? The active button reports progress and both generation controls are temporarily disabled.
- How are browser tests deterministic? Playwright intercepts assistant replies. A separate synthetic live check exercised generation and clipboard output.

## Phase 16 · Release verification

- How do you know setup works outside the original working tree? A fresh checkout installed both lockfiles, migrated and seeded new PostgreSQL databases, and ran both production builds and test suites.
- What was tested with live data from the provider? The summary and draft used a synthetic lead. Chromium exercised editing the draft and copying it after the real response.
- Where are the project boundaries documented? The setup and remaining constraints are in the README, design tradeoffs in Decisions, and the main workflow in the demo walkthrough.
