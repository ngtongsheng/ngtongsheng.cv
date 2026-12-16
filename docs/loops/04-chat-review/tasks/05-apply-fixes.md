---
tier: frontier
why: Prompt and output-rule changes on a live agent, verified with a paid eval
depends: [04]
---
# 05 Apply fixes from the first report, verify, merge
## Goal
Prompt/output-rule fixes from the first report are live, proven by the eval, and the raw export is gone.
## Context
- Follow `.claude/skills/chat-review/SKILL.md` phases 6-9 using the report from #04.
- Merge+deploy is pre-approved when all checks and the eval pass (loop D5). Loop branch rules from global AGENTS.md
  apply (worktree branch `loop/04-chat-review`); the skill's own branch name is for standalone runs.
- Profile fact gaps go to the report's "Facts needed" and to loop.md Owner actions; never invent facts.
## Files to touch
Decided by the report; expect `src/profile/instructions*`, `src/server/output-rules.ts`, the eval question set,
the report itself (Fixes applied, Verification). Over ~5 files: apply the top fixes only and list the rest as a
proposed loop in the report.
## Steps
Phases 6-9 of the skill.
## Acceptance
- `pnpm check && pnpm typecheck && pnpm test && pnpm build` exit 0.
- `pnpm eval` run; for each new eval question the answer in `chat-eval.md` shows the fix holding (quote nothing
  from visitors; eval questions are paraphrases).
- Report sections Fixes applied and Verification filled in.
- `chat-review/export.json` and `chat-eval.md` deleted; `chat-review/owner-keys.json` kept.
- Merged to main and pushed; project table row in `~/work/AGENTS.md` updated by execute-loop.
## Out of scope
Profile facts the owner has not supplied; UI changes (list them as findings).
