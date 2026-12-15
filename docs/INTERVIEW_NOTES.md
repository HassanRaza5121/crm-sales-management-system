# Interview notes

## Phase 1 · Repository foundation

The repository documents the scope, workflow and technical decisions before implementation.

- Why a monorepo? One revision captures the API, frontend and setup instructions.
- Why a modular monolith? The team gets clear feature boundaries inside a single deployable API.
- Why use a database constraint for automation? It enforces uniqueness even when two requests race.
