---
model: opus
effort: medium
why: Concurrency-sensitive money and abuse controls; mistakes cost real money
depends: [05]
---
# 06 Bot check, limits, daily cap
## Goal
A bot cannot run up the bill or flood the site.
## Context
Implement exactly the sections "Conversation flow", "Bot check and sessions", "Limits" and "Daily cap" of
`docs/loops/01-island-resume/assets/security-design.md`. Plain Turnstile script, no wrapper package.
Tests use Turnstile's published always-pass and always-fail keys or a mocked verifier.
## Files to touch
`src/server/session.ts`, `src/server/bot-check.ts`, `src/server/limits.ts`, `src/server/daily-cap.ts`, `src/server/visitor.ts`,
`src/app/api/session/route.ts`, `src/app/api/conversation/route.ts`, matching `*.test.ts`, `src/conversation/conversation.tsx`
## Steps
1. Signed session cookie and bot check, triggered by the first message rather than page load.
2. Atomic limits and the one-answer-at-a-time rule.
3. Reservation and settlement for the daily cap, including abandoned streams.
4. Plain visitor messages for each limit: too many messages, come back tomorrow, please verify again.
## Acceptance
`pnpm check`, `pnpm typecheck`, `pnpm test`, `pnpm build` exit 0. PGlite tests prove: request 41 in a day is refused; message 21 in a conversation is
refused; a tampered cookie is refused; a bad bot-check token creates no session; concurrent reservations never exceed US$1 in total; a call is
not made when over cap; an abandoned stream still settles; a stale reservation counts as spent; database failure refuses the request.
## Out of scope
Output rules, PDF, headers.
