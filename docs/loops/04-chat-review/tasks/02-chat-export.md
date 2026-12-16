---
tier: standard
why: DB query plus filtering rules that need tests; reuse of server HMAC code across script/server boundary
depends: [01]
---
# 02 Chat export script with owner/test filtering
## Goal
`pnpm chats:export [--since YYYY-MM-DD]` writes `chat-review/export.json` holding only real visitor conversations,
pseudonymised, and prints a one-line summary (kept / dropped-owner / dropped-test / total).
## Context
- Decisions D1, D2, D3, D6, D9 in `../loop.md`.
- Schema: `db/migrations/0001_initial.sql` (`conversation`, `message` with `role`, `content`, `blocked_reason`,
  `created_at`; `company_page` for slug/role). Conversations auto-delete after 90 days (`src/server/retention.ts`).
- Visitor key = `createHmac("sha256", VISITOR_KEY_SECRET).update(ip).digest("hex")` in `src/server/visitor.ts`.
  That file imports `server-only`, which throws in plain node; extract the pure HMAC into a small shared module both
  use, matching how `scripts/company-add.ts` imports from `src/server/` (check what it imports and why it works).
- Script conventions: see `scripts/company-add.ts` (Pool from `@neondatabase/serverless`, `import.meta.url` main
  guard, plain error messages). Env is validated at the boundary with zod; only `DATABASE_URL` and
  `VISITOR_KEY_SECRET` are needed. A missing/empty var: exit 1 with a message naming it (owner action in loop.md).
- Test question sources: the question arrays in `src/eval/chat.eval.test.ts` and visitor message strings in
  `scripts/attack/content-cases.ts`. Export those arrays (or move them to a small `src/eval/questions.ts`) rather
  than copying them.
## Files to touch
- `scripts/chats-export.ts` (new): IO only (env, IP lookup, query, write file)
- `src/eval/chat-filter.ts` (new): pure filtering + pseudonymising
- `src/eval/chat-filter.test.ts` (new)
- shared HMAC module + `src/server/visitor.ts` import change
- `src/eval/questions.ts` if you move the eval questions
## Steps
1. Fetch current public IPs from `https://api.ipify.org` and `https://api6.ipify.org` (either may fail; IPv6 often
   does; continue with what you get, warn if both fail). Hash each, append new keys to `chat-review/owner-keys.json`.
2. Query conversations with `created_at >= since` (default: all), their messages ordered by time, and company slug.
3. Filter: drop conversations whose `visitor_key` is in owner keys; drop conversations where any user message,
   normalised (trim, lowercase, collapse whitespace), equals a known eval/attack question.
4. Pseudonymise: replace `visitor_key` with `visitor-1..n` and conversation id with `chat-1..n`. Never write raw keys
   or ids into export.json.
5. Write `chat-review/export.json`: `{ exportedAt, since, conversations: [{ alias, visitor, company, startedAt,
   messages: [{ role, content, blockedReason, at }] }] }`. Print the summary line.
## Acceptance
- `pnpm check && pnpm typecheck && pnpm test` exit 0.
- Tests (filter module, through its public function): owner key dropped; eval-question match dropped regardless of
  case/whitespace; a real visitor kept; aliases stable and no raw key/id in output.
- `pnpm chats:export` runs against production and prints the summary line, or fails with the named missing variable
  (then mark blocked: owner action and continue to #03).
- Delete `chat-review/export.json` after verifying; keep `owner-keys.json`.
## Out of scope
Analysis, the skill, any write to the database.
