---
model: sonnet
effort: high
why: Routing, tailoring and link privacy; normal feature complexity
depends: [07]
---
# 09 Company pages
## Goal
The owner adds a tailored page with one command. The link tailors the answers, welcome and cafe sign.
## Context
Read "Company pages" in `docs/loops/01-island-resume/assets/security-design.md`. URL form: `/{company}/{role}-{code}`, code 4 random lowercase alphanumerics
from `crypto`. Company welcome text is in task 04's `src/conversation/welcome.ts`. Answers lead with what this company cares about, still only from the profile and still honest about gaps.
The AI already has the job description, so answers should not ask for one.
## Files to touch
`src/app/[company]/[role]/page.tsx`, `src/server/company-page.ts`, `src/server/company-page.test.ts`, `scripts/company-add.ts`, `src/profile/instructions.ts`,
`src/server/session.ts`
## Steps
1. `pnpm company:add <file.json>`: validates company name, role title, job description and context with zod, inserts with the owner database URL, prints the full link. Document the JSON shape in the README.
2. Route resolves a valid link to company data; anything else renders the public page identically. Associate the company with the conversation in the signed session, server-side.
3. Pass company name to `setCafeSign`, and company data into instructions as owner-written context.
4. Hide the upload control on company links.
## Acceptance
`pnpm check`, `pnpm typecheck`, `pnpm test`, `pnpm build` exit 0. Tests prove: valid link loads its company; wrong code, bad characters and SQL-like input all get the public page with the same status; a client cannot switch company by sending a field; the slug pattern rejects path tricks.
## Out of scope
An admin screen.
