# Decisions

## Application and infrastructure

A monorepo keeps the Next.js frontend and NestJS API on one revision. Separate deployable services and separate repositories would add coordination for a single sales team.

Prisma supplies typed PostgreSQL queries and checked-in migrations. The assessment fixes this choice over alternative ORMs. The API runs as a modular monolith without Redis, Docker or a separate worker.

Gemini is called through a provider interface on the backend. The contract can be tested without consuming provider quota.

Lead qualification schedules one follow-up using a database uniqueness constraint and the same transaction as the status change. A queue would create an additional failure boundary for this synchronous rule.
