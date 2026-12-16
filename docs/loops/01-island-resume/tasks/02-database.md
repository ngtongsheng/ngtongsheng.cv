---
model: sonnet
effort: high
why: Schema and retention underpin limits and privacy; normal feature complexity
depends: [01]
---
# 02 Database and retention
## Goal
Postgres schema on Neon, a small query layer that tests can run against PGlite, and 90-day deletion.
## Context
Read `docs/loops/01-island-resume/assets/security-design.md`, sections Limits, Daily cap and Platform.
Use `@neondatabase/serverless` HTTP queries at runtime and plain SQL migrations. No ORM.
## Files to touch
`db/migrations/0001_initial.sql`, `scripts/migrate.ts`, `src/server/database.ts`, `src/server/retention.ts`,
`src/app/api/retention/route.ts`, `vercel.json`, `src/server/retention.test.ts`
## Steps
1. Tables: `conversation` (id uuid, visitor_key, company_page_id null, message_count, answering_since null, created_at),
   `message` (id, conversation_id, role, content, blocked_reason null, created_at), `company_page` (id, company_slug, role_slug,
   code, company_name, role_title, job_description, company_context, active, created_at; unique company_slug + role_slug),
   `usage_counter` (key, window_start, count; primary key on both), `daily_spend` (day, reserved_usd, spent_usd).
2. Indexes for lookups and retention. Cascade messages on conversation delete.
3. `database.ts`: a typed `query(text, params)` interface with a Neon implementation and an injectable test one.
4. `scripts/migrate.ts`: applies ordered migrations, recording them, using `MIGRATION_DATABASE_URL`. Create the restricted
   runtime role's grants in the migration, per security-design Platform.
5. Retention deletes conversations older than 90 days and old counters. Route is protected per security-design and
   called by a daily Vercel cron in `vercel.json`.
## Acceptance
`pnpm test` passes with PGlite tests proving: migration applies cleanly; a 91-day-old conversation and its messages are deleted
and an 89-day-old one kept; the retention route returns 401 without the correct bearer token.
`pnpm check && pnpm typecheck` exit 0.
## Out of scope
Limit logic (task 06), the company add command (task 09).
