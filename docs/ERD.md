# Database relationships

```mermaid
erDiagram
  USER ||--o{ LEAD : owns
  USER ||--o{ DEAL : owns
  USER ||--o{ TASK : receives
  USER ||--o{ NOTIFICATION : receives
  USER ||--o{ ACTIVITY : authors
  USER ||--o{ DEAL_STAGE_HISTORY : records
  COMPANY |o--o{ CONTACT : employs
  COMPANY |o--o{ LEAD : relates
  COMPANY |o--o{ DEAL : relates
  CONTACT |o--o{ LEAD : relates
  CONTACT |o--o{ DEAL : relates
  CONTACT |o--o{ TASK : relates
  LEAD ||--o{ DEAL : originates
  LEAD |o--o{ TASK : relates
  LEAD |o--o{ ACTIVITY : relates
  DEAL |o--o{ TASK : relates
  DEAL |o--o{ ACTIVITY : relates
  DEAL ||--o{ DEAL_STAGE_HISTORY : has
```

Every record has a UUID primary key. Tasks require at least one linked record, activities require exactly one parent, and deal values cannot be negative. PostgreSQL enforces these constraints in the migration. Company, contact, lead, deal and task records support archival.

Tasks optionally carry a unique `automationKey`. Manual tasks leave it null. Qualified leads use a stable key derived from their UUID, allowing one automated follow-up for each lead.
