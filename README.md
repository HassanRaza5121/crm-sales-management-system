# CRM Sales Management System

A single-workspace CRM for small sales teams, with lead and company management, a deal pipeline, follow-up tasks, sales reporting and Gemini-assisted drafting.

The application uses NestJS, Prisma and PostgreSQL on the backend and Next.js with Tailwind CSS on the frontend.

See [the assessment](docs/ASSESSMENT.md) and [implementation roadmap](docs/PROGRESS.md).

## Backend setup

Use Node.js 22 or newer and a PostgreSQL database. From `backend/`, run `npm ci` and copy `.env.example` to `.env`. Set `DATABASE_URL`, a random `JWT_SECRET` of at least 32 bytes, and `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` and `SEED_REP_PASSWORD` for the synthetic seed. Seed passwords must be at least 12 characters and at most 72 bytes.

Run `npx prisma migrate deploy`, `npm run db:seed`, `npm run build`, and `npm start`. The API defaults to port 3001. Health is at `/health` and Swagger is at `/api/docs`.

Run `npm run lint`, `npm run typecheck`, `npm run build`, and `npm test` to verify the backend.

API integration tests require a separate migrated PostgreSQL database. Put its URL in `backend/.env.test` with a test-only `JWT_SECRET`, run `DATABASE_URL=<test-database-url> npx prisma migrate deploy` from `backend/`, and run `npm test`. Integration tests generate and clean up their own records.

Set `GEMINI_API_KEY` in `backend/.env` to enable the assistant. Only the backend needs this variable. On a network that supplies an HTTPS proxy, start Node with environment proxy support, for example `NODE_USE_ENV_PROXY=1 npm start` on Node.js 24.

## Frontend setup

In a second terminal, open `frontend/` and run `npm ci` and `npm run dev`. Open `http://localhost:3000` and sign in with the seeded administrator email and password. The frontend uses `http://localhost:3001` by default. If you move the API, set `NEXT_PUBLIC_API_URL` in `frontend/.env.local` and set the backend's `FRONTEND_ORIGIN` to the exact browser origin.

Run `npm run lint`, `npm run typecheck`, and `npm run build` from `frontend/` to verify the frontend.
