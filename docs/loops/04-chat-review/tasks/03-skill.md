---
tier: standard
why: Writing an agent-facing procedure that must run unattended and interactively
depends: [02]
---
# 03 Write the chat-review skill
## Goal
`.claude/skills/chat-review/SKILL.md` lets a fresh agent run a full review cycle with no other context.
## Context
- Load the `writing-for-agents` skill first and follow it.
- Decisions D2-D7 in `../loop.md` are the skill's rules; restate them in the skill (it must not depend on this loop).
- Global rules (`~/.agents/AGENTS.md`) apply: name tiers not models, resolve verbs via `~/.agents/harness.md`.
## Files to touch
- `.claude/skills/chat-review/SKILL.md` (new)
- `.claude/skills/chat-review/report-template.md` (new)
- `AGENTS.md` (one line under Scripts or a new "Skills" line pointing to the skill)
## Steps
Write the skill with these phases (keep it under ~120 lines):
1. **Watermark**: newest review report date → `--since`. Warn if older than 60 days (chats delete at 90).
2. **Export**: `pnpm chats:export --since <date>`. Missing-variable failure: tell the owner the exact fix, stop.
   Zero conversations: write a short report saying so, delete export, stop.
3. **Owner check**: list conversations that still look like the owner or a test (site debugging, repeated probing).
   Interactive: ask once (multiple choice). Unattended: exclude them and list them in the report.
4. **Analyse** (frontier tier) every kept conversation against this rubric: wrong or invented facts vs
   `src/profile/`; unanswered or evasive answers; questions the profile cannot answer (fact gaps); tone (recruiter
   consultant, concise); over-blocking (`blockedReason` on a fair question) and under-blocking; language handling;
   drop-off (visitor left after a bad answer); job-fit/job-post flows; company-link pages vs public page.
   Also record: count, companies, top question themes.
5. **Report**: `YYYY-MM-DD.md` from the template (now kept in the gitignored `chat-review/reports/`); findings ranked by visitor impact, each with a
   proposed fix and its type (prompt / output rule / profile fact / UI / no action). Privacy rules from D3.
6. **Fix** on branch `chat-review/YYYY-MM-DD`: add each failed question (paraphrased) to the eval question set;
   apply prompt and output-rule fixes; never invent profile facts, list them as "Facts needed" for the owner.
   Over ~5 files or any architecture change: stop fixing and propose `/plan-loop` in the report.
7. **Verify**: `pnpm check`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm eval`; read `chat-eval.md` answers
   for the new questions and confirm each fix holds. Record results in the report.
8. **Ship**: merge to main and push (deploys; pre-approved when step 7 passes), delete the branch.
9. **Clean up**: delete `chat-review/export.json` and `chat-eval.md`; keep `owner-keys.json`. Mistakes or
   corrections: one line in `~/work/vault/lessons.md`.
Report template sections: Window and counts · Excluded (owner/test/doubtful, counts only) · Themes · Findings
(ranked table) · Fixes applied · Facts needed (owner questions) · Verification · Next review due (date + 60 days).
## Acceptance
- `pnpm check` exits 0 (markdown is not linted but the AGENTS.md edit must not break anything).
- Skill reads standalone: no reference to loop 04 or its decision IDs.
- Frontmatter `name: chat-review` and a description that triggers on "review chats", "check who chatted",
  "chat review", "/chat-review".
## Out of scope
Running the skill (that is #04/#05).
