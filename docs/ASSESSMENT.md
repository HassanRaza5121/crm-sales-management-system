# CRM assessment

Build an "AI-Powered CRM & Sales Management App" for ONE small sales team (junior-to-mid level, individual repo). Prioritize correctness, secure access, clean data relationships and complete flows. A smaller feature done properly beats many unfinished screens. Docker, Redis, queues, CI/CD, VPS hosting and microservices are NOT required. It must run locally from the README.

## Roles

- Admin: manages users and all CRM records, assigns leads, sees the overall dashboard.
- Sales Representative: manages only assigned leads and their related contacts/deals, own tasks, personal dashboard.
- Seeded admin account required. No public signup. Admin creates/activates/deactivates sales users.
- Roles and record ownership MUST be enforced on the backend.

## Core Features

A. Leads: create, view, update, archive. Fields: name, email, phone, company, source, status, priority, assigned rep, notes. Search by name/email; filters for status, source, owner; SERVER-SIDE pagination. Detail shows related activities and deals.
   Status: New, Contacted, Qualified, Converted, Lost. Priority: Low, Medium, High. Source: Website, Referral, Social Media, Other.
B. Companies (name, website, industry optional) and contacts (name, email, phone) linked to a company. Leads and deals can reference a company/contact. Detail pages show related records.
C. Deals: create, view, update, archive; linked to a lead and company/contact. Fields: title, estimated value, expected close date, stage, assigned rep. Stage history kept. Table view (Kanban added after the core release).
   Stages: New Opportunity -> In Discussion -> Proposal -> Negotiation -> Won / Lost.
D. Tasks linked to a lead, contact or deal (title, optional description, due date, assigned user, status Pending/Completed/Cancelled; upcoming and overdue views). Activity notes against a lead or deal.
E. Dashboard: total leads + breakdown by status; open deal count + total open pipeline value; won deal value for a selected date range; pending/overdue tasks; per-rep summary; at least one date filter. All metrics calculated from the database, never hardcoded.

AI ASSISTANT (real LLM API, called ONLY from the backend, key only in env vars)
1. Lead Summary: "Generate Summary" on lead details; uses saved lead details and notes; concise; includes follow-up considerations; must NOT invent missing facts; can be regenerated.
2. Email Draft: for a selected lead, personalized from CRM context; returns subject + body; user can edit it; NEVER sent automatically.
Also: handle timeouts, provider errors and empty/invalid responses; do not send unnecessary personal data (no phone, no email) to the provider; AI output must never change CRM records without user confirmation.

## Automation (Chosen)

When a lead becomes Qualified, automatically create a follow-up task. Must NOT create duplicates if the same event is processed more than once (database-backed idempotency: unique automationKey such as "lead-qualified:<leadId>").

## Engineering Expectations

REST APIs with clear controller / service / data-access separation; server-side payload validation and ONE consistent error response shape; server-side filtering, sorting and pagination on major lists; database transactions where related records change together; secrets in env vars plus .env.example (names only); migrations plus seed/demo data (synthetic only); no stack traces or secrets exposed to clients; invalid IDs and missing records handled safely; ERD/schema diagram; indexes on frequently searched/filtered fields.
ENTITIES: users, leads, companies, contacts, deals, deal stage history, tasks, activities, notifications (implemented after the core release). Primary keys, foreign keys, sensible constraints, timestamps.

## Testing

Unit tests for business logic (lead assignment, deal stage rules); API integration tests for auth and core lead/deal endpoints; role/ownership tests (a rep accessing another rep's record); validation and error-case tests; automation idempotency test; AI provider MOCKED plus a provider-failure test. Full E2E is not required, but the main journey must be demonstrable manually or with a few browser tests.

## Submission

GitHub repo with meaningful commits and clear structure; README (prerequisites, env vars, DB setup/migrations/seeding, run commands); .env.example (names only); migrations, seed, ERD; Swagger/OpenAPI docs; tests with instructions; demo of login, lead/contact management, deal progression, follow-up, dashboard, AI output and the automation.
RULES: never commit keys, passwords or real customer data. Optional extras (CSV import, Kanban, charts, lead scoring) only after ALL core work is complete.
