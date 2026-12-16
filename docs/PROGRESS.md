# Progress

## Roadmap

| # | Phase | Branch | Tag | Status |
|---|-------|--------|-----|---|
| 1 | Repository Foundation & Documentation | chore/repository-foundation | v0.1.0 | Complete |
| 2 | Backend Foundation & Database Schema | feat/backend-foundation-database | v0.2.0 | Complete |
| 3 | Authentication & User Management | feat/auth-user-management | v0.3.0 | Complete |
| 4 | Lead Management | feat/lead-management | v0.4.0 | Complete |
| 5 | Companies & Contacts | feat/companies-contacts | v0.5.0 | Complete |
| 6 | Deal Pipeline & Stage History | feat/deal-pipeline | v0.6.0 | Complete |
| 7 | Tasks & Activities | feat/tasks-activities | v0.7.0 | Complete |
| 8 | Dashboard & Analytics | feat/dashboard-analytics | v0.8.0 | Complete |
| 9 | AI Assistant Integration | feat/ai-assistant | v0.9.0 | Complete |
| 10 | Lead Qualification Automation | feat/qualification-automation | v0.10.0 | Complete |
| 11 | Backend Quality & Security Hardening | chore/backend-hardening | v0.11.0 | Complete |
| 12 | Frontend Foundation & Authentication | feat/frontend-foundation-auth | v0.12.0 | Complete |
| 13 | Frontend CRM Management | feat/frontend-crm-management | v0.13.0 | Complete |
| 14 | Frontend Pipeline, Tasks & Dashboard | feat/frontend-pipeline-dashboard | v0.14.0 | Complete |
| 15 | Frontend AI Assistant | feat/frontend-ai-assistant | v0.15.0 | Complete |
| 16 | Release Preparation & Documentation | chore/release-preparation | v1.0.0 | Complete |
| 17 | Frontend Review and Fixes | fix/frontend-review | v1.0.1 | Complete |

## Current status

- All 16 phases are complete with release tag `v1.0.0`.
- A fresh checkout verified dependency installation, PostgreSQL migrations and seeding, and production startup. Both apps passed lint, type checking and build.
- All 28 backend tests and three Playwright tests passed. Chromium also verified the live Gemini summary and editable email draft with clipboard copy.
- Production dependency audits passed for both apps. The working tree and reachable Git history passed the credential scan.
- The [README](../README.md) and [demo walkthrough](DEMO_CHECKLIST.md) describe how to run and review the release.

## Render deployment

- The `chore/deployment` branch adds the free web service and PostgreSQL Blueprint. Locally verified the same-origin health endpoint, login, and authenticated dashboard, along with migrations and administrator-only initialization on a new database.
- Render registered the Blueprint but could not plan resource creation because the workspace requires billing information. Retry the existing Blueprint plan after billing setup, then review the proposed resources and confirm that Render serves the app.

## Railway demo

- The initial free trial deployment used `d8ac183` on `chore/deployment` with a separate PostgreSQL database and synthetic seed data.
- Verified hosted sign-in, administrator and representative dashboard scope, a single automated follow-up after requalification, and live Gemini summary and email draft generation. Railway reported a zero-dollar current bill on the trial. Runtime secrets are stored in the Railway service environment.

## Optional assessment improvements

- Added lead CSV preview, import, and export, the deal board, assignment and won-deal notifications, explainable lead scoring, weekly sales reporting, and proposal-stage follow-up automation.
- Added account password changes with session invalidation. The existing hosted database is preserved. For a real workspace, disable automatic demo seeding and change the initial sign-in details.
- All 33 backend and four browser tests passed locally against PostgreSQL. A separate Chromium check moved a deal by dragging, received its won notification, and marked the inbox read.
- Published and verified the updated [Railway workspace](https://relay-crm-demo.up.railway.app/login). It runs `f03e85f` from `feat/optional-improvements` with demo seeding disabled. The production migration retained the existing database records. Railway reported a zero-dollar current bill on the trial.

## Frontend review

- Added session recovery for temporary API failures and preserved workspace URLs through sign-in.
- Kept unsaved lead drafts visible when activity updates refresh the record. CSV export waits for the active search filter.
- Added keyboard-accessible mobile navigation and a dedicated `/deals/board` route.
- Both applications passed lint, type checking, and production builds. All 33 backend tests and six Chromium tests passed against PostgreSQL.

## Repository workflow and organization

- Branch `chore/repository-workflow` targets release `v1.1.0`. The lead module separates DTOs, controller, service, repository, ownership and qualification. Feature UI lives under `frontend/features`.
- The pull request workflow runs CRM checks with disposable databases. See CONTRIBUTING.md for required repository settings.

## Sales dataset

- `feat/realistic-sales-data` targets `v1.1.1`. A fresh demo seed produces 100 active leads with fictional sales activity across both representatives and all deal stages. Running the seed twice on a fresh migrated database preserved the counts.

## Sales record fixes

- Branch `fix/crm-record-links-and-activity` targets `v1.1.3`. Lead and deal writes validate the resulting company and contact when a link changes. Archived links retain their names. Activity history uses the paginated API.
