# Island Resume

Public interactive resume: a 3D island with a conversation about Tong Sheng. Private company links tailor answers.

Free runners: allowed

## Stack

Next.js 16 (App Router, `src/`, `proxy.ts` not middleware), React 19, TypeScript strict, zod, Biome, Vitest.
Node and pnpm are pinned in `mise.toml`. Server env is validated lazily in `src/config/env.ts`.

## Scripts

`pnpm dev` · `pnpm build` · `pnpm start` · `pnpm check` (Biome) · `pnpm format` · `pnpm typecheck` · `pnpm test`.
Run these before calling anything done; CI runs check, typecheck, test and build.
Reviewing visitor chats (report, fixes, deploy): follow `.claude/skills/chat-review/SKILL.md`.
Company pages (`pnpm company:add`, `pnpm company:list`, `pnpm company:off`): follow the `company-page` skill.
Chapter videos (`video/` kit, house style, render and verify): follow `.claude/skills/video/SKILL.md`.

## Rules

- Global agent rules apply (`~/.agents/AGENTS.md`). Dependencies are limited to loop decision D21.
- `docs/loops/01-island-resume/assets/security-design.md` governs all security work. Read it first.
- Read `node_modules/next/dist/docs/` before using a Next API you are unsure of.
- Never commit `.env*` other than `.env.example`. Nothing secret goes in the profile, prompts or company notes.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
