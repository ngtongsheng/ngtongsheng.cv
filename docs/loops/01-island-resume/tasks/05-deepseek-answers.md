---
model: sonnet
effort: high
why: Core answer path; provider API must be confirmed from current docs
depends: [02, 04]
---
# 05 DeepSeek answers from the profile
## Goal
Real streamed answers grounded only in the profile, stored server-side.
## Context
Follow the Conversation flow in `docs/loops/01-island-resume/assets/security-design.md`; tasks 06 and 07 add the guards it lists.
The client sends only `{ message }`. History comes from the database.
Profile source: the profile repo (now `ngtongsheng/ngtongsheng`), `README.md`, `docs/01` to `docs/08`, and the
owner's base system prompt for the interactive resume. Read with `gh`. Copy the content into this repo.
Change the base prompt: remove "Do not store, repeat, or reuse" (conversations are saved for 90 days), keep third person,
add that email is the only contact detail and is `ngtongsheng@gmail.com`. Remove the prompt's opening message; the welcome is fixed UI text.
Confirm the V4 Flash model slug and the provider package from current DeepSeek and AI SDK docs. If DeepSeek's docs and platform page
disagree on prices, record the higher ones.
## Files to touch
`src/profile/profile.ts`, `src/profile/instructions.ts`, `src/server/deepseek.ts`, `src/app/api/conversation/route.ts`,
`src/server/conversation.ts`, `src/server/conversation.test.ts`, `src/conversation/conversation.tsx`
## Steps
1. Bundle the profile into the prompt at build time, with a stable prefix so DeepSeek's automatic caching applies.
2. Implement storage of each message and answer, and streaming with `maxOutputTokens` 600 and a 30-second abort.
3. Connect the UI and show a plain message on failure.
## Acceptance
`pnpm check`, `pnpm typecheck`, `pnpm test`, `pnpm build` exit 0. Tests, with the model mocked, prove: history is read from the database and
client-supplied history or roles are rejected by the strict schema; both turns are stored. A test fails if the bundled profile or
instructions contain a phone-number pattern.
## Out of scope
Bot check and limits (06), output rules (07).
