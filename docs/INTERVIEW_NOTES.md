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
