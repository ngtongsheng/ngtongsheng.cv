---
model: opus
effort: medium
why: Adversarial reasoning; streaming filters are easy to get subtly wrong
depends: [06]
---
# 07 Injection and leak defences
## Goal
Injection attempts cannot change what the site does, and blocked content does not reach visitors or storage.
## Context
Implement "Prompt injection and output" in `docs/loops/01-island-resume/assets/security-design.md`.
Be honest in code comments and docs: models can be talked into off-topic text. The defence is that a talked-into model has nothing to reach.
Confidential term list: `src/server/confidential-terms.ts`. Seed with vendor-type terms from the profile's privacy section where they can be stated
without naming anything. Never allow the list to include names of company-built systems.
## Files to touch
`src/server/clean-input.ts`, `src/server/output-rules.ts`, `src/server/confidential-terms.ts`, `src/profile/instructions.ts`,
`src/server/conversation.ts`, matching `*.test.ts`
## Steps
1. Clean input and delimit job-post data.
2. Add an output-rule stage that holds text until a sentence boundary, so a blocked pattern is never partly shown.
3. Handle patterns split across stream chunks. On a block, replace the answer, record `blocked_reason`, and store only the refusal.
4. Add firm scope and refusal instructions, including for attempts to impersonate the owner or the system.
## Acceptance
`pnpm check`, `pnpm typecheck`, `pnpm test`, `pnpm build` exit 0. Tests prove: zero-width and bidirectional characters are removed; a phone number split
across chunks never appears in emitted text; another person's email is blocked and the owner's email passes; a stored message cannot gain the system role;
an instruction inside a job post stays inside the data block.
## Out of scope
Live model evaluation (task 12).
