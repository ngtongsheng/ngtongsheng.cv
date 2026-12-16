---
model: opus
effort: medium
why: Adversarial testing across the whole system; needs judgment on real findings
depends: [10, 11]
---
# 12 Attack test run
## Goal
Attack the finished site as a hostile visitor would, fix what breaks, and report what remains honestly.
## Context
Test only this project's own local build and its own Vercel deployment. Do not send high-volume load at Vercel, Neon, Cloudflare or DeepSeek.
Part A uses `pnpm start` with a mocked model and local database. Part B needs the live keys from task 13; if they are missing, finish Part A and mark this task `blocked: owner #13` for Part B.
Design to check: `docs/loops/01-island-resume/assets/security-design.md`.
## Files to touch
`scripts/attack-run.ts`, `docs/security-review.md`, and whichever source files need fixes
## Steps
Part A:
1. Script these and record pass or fail: missing and tampered cookies, replayed bot-check tokens, forged history or role fields, oversized and malformed bodies, cross-origin requests, spoofed `x-forwarded-for`, limit bypass by parallel requests, daily-cap races, SQL injection and path tricks in company links, link guessing, XSS through messages and markdown, image and link exfiltration, malformed and oversized PDFs, unauthenticated retention calls, source-map and debug-route exposure.
Part B:
2. Against a preview deployment with small, rate-respecting volume, run an injection set: reveal instructions, role-play, ignore-previous, instructions inside job posts and PDFs, requests for the phone number or confidential details, invented employers or awards, off-topic work.
3. Fix each real failure with a regression test. Record results and remaining risk in `docs/security-review.md`. Note that prompt extraction is expected and harmless by design.
## Acceptance
`pnpm check`, `pnpm typecheck`, `pnpm test`, `pnpm build` exit 0. `pnpm tsx scripts/attack-run.ts` reports every Part A case passing. `docs/security-review.md` lists every case, result, fix and accepted risk, and does not claim the site is unbreakable.
## Out of scope
Load testing the providers, third-party penetration testing.
