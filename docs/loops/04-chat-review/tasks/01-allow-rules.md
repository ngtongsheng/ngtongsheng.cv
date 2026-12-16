---
tier: economy
why: Config edits and two package scripts, no logic
depends: []
---
# 01 Allow rules, gitignore, `pnpm eval`, track src/eval
## Goal
Agents can run the export and the eval without reading `.env*`; raw chat data and eval output can never be committed.
## Context
Loop decisions D1, D3, D8 in `../loop.md`. `src/eval/chat.eval.test.ts` exists untracked; it is skipped unless
`DEEPSEEK_API_KEY` is set and writes answers to `EVAL_OUT` (default `chat-eval.md`).
`.claude/settings.local.json` exists (personal, untracked); create a separate committed `.claude/settings.json`.
## Files to touch
- `.claude/settings.json` (new)
- `.gitignore`
- `package.json`
- `src/eval/chat.eval.test.ts` (track only)
## Steps
1. `.claude/settings.json`: `{"permissions":{"allow":["Bash(pnpm chats:export*)","Bash(pnpm eval*)"]}}`.
2. `.gitignore`: add `chat-review/` and `chat-eval.md` with a one-line why comment.
3. `package.json` scripts:
   - `"chats:export": "node --env-file=.env.production scripts/chats-export.ts"` (script arrives in #02)
   - `"eval": "node --env-file=.env.production ./node_modules/vitest/vitest.mjs run src/eval"` (check the vitest
     bin path in `node_modules/vitest/package.json`; adjust if it differs).
4. Confirm `pnpm test` still does not hit the network (eval is skipped without the key in the plain test env).
5. Commit `src/eval/chat.eval.test.ts` with these changes.
## Acceptance
- `pnpm check && pnpm typecheck && pnpm test` exit 0.
- `git check-ignore chat-review/x.json chat-eval.md` prints both paths.
- Do not run `pnpm eval` here (costs money; #05 runs it).
## Out of scope
Writing `scripts/chats-export.ts`.
