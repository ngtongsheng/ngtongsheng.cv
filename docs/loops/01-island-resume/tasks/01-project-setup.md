---
model: sonnet
effort: high
why: Foundation every task relies on; version-sensitive tooling choices
depends: []
---
# 01 Project setup and checks
## Goal
A running Next.js app in this repo with strict checks, and CI matching local checks.
## Context
Allowed dependencies are in `docs/loops/01-island-resume/loop.md` decision D21. Install latest stable versions and
read their docs in `node_modules` before use. Node and pnpm pinned in `mise.toml`. App Router, `src/` directory.
Next 16 uses `proxy.ts` rather than middleware.
## Files to touch
`package.json`, `tsconfig.json`, `biome.json`, `mise.toml`, `vitest.config.ts`, `.gitignore`, `.github/workflows/ci.yml`,
`src/app/layout.tsx`, `src/app/page.tsx`, `src/config/env.ts`, `.env.example`, `README.md`, `AGENTS.md`
## Steps
1. Scaffold Next.js with TypeScript, pnpm and no ESLint. Add Biome and Vitest.
2. Set `strict` and `noUncheckedIndexedAccess`. Scripts: `dev`, `build`, `start`, `check`, `format`, `typecheck`, `test`.
3. `src/config/env.ts`: zod-validated server environment. Required: `DATABASE_URL`, `DEEPSEEK_API_KEY`,
   `TURNSTILE_SECRET_KEY`, `SESSION_SECRET`, `VISITOR_KEY_SECRET`, `CRON_SECRET`, plus public
   `NEXT_PUBLIC_TURNSTILE_SITE_KEY`. Parse lazily so the build does not require secrets. Import `server-only`.
4. `.env*` ignored except `.env.example`. For local work use Turnstile's published always-pass test keys.
5. CI runs check, typecheck, test and build on pull requests and on main, with dummy env values.
6. `AGENTS.md`: one screen naming stack, scripts and that `docs/loops/01-island-resume/assets/security-design.md` governs
   security work.
## Acceptance
`pnpm check`, `pnpm typecheck`, `pnpm test` and `pnpm build` all exit 0. `git check-ignore .env.local` prints the path.
## Out of scope
UI, database, any AI call.
