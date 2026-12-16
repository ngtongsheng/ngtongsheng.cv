# Loop 04: Chat review
Orchestrator: standard
## Goal
Read real visitor conversations from Neon (excluding the owner and test runs), find where the agent answers badly,
fix what can be fixed, and package the whole cycle as a repeatable `chat-review` skill. Done: skill committed, first
review report written, fixes merged and live, raw transcripts deleted. (Reports later moved to the gitignored
`chat-review/reports/` when the repo went public.)
## Decisions
| ID | Decision | Why | Rejected |
|---|---|---|---|
| D1 | `pnpm chats:export` loads `.env.production` itself (`node --env-file`), runs SELECT only, writes gitignored JSON; repo `.claude/settings.json` allows `Bash(pnpm chats:export*)` | Agents are denied `.env*` reads; the secret never enters agent context | Owner runs every export |
| D2 | Exclude owner and tests: each export appends the HMAC (VISITOR_KEY_SECRET) of the machine's current public IPv4 and IPv6 to gitignored `chat-review/owner-keys.json` and drops those visitor keys; also drops conversations whose visitor messages match eval/attack questions. Doubtful "looks like the owner" chats: excluded by default and listed in the report (interactive skill runs ask the owner) | Owner IP changes; key file accumulates; content match catches eval/attack runs | Manual ID lists, content-only heuristics |
| D3 | Raw export lives in gitignored `chat-review/`, deleted at the end of every run; committed report paraphrases, no conversation IDs or visitor keys, quotes max ~10 words | Visitor chats are personal data of recruiters | Keeping a local archive |
| D4 | Skill output: report + new eval questions + prompt/output-rule fixes on a branch; missing profile facts become owner questions in the report (never invented); changes over ~5 files go to `/plan-loop` | Profile facts are owner truth | Report only, always plan-loop |
| D5 | Merge to main (deploys Vercel) is pre-approved when check, typecheck, test, build and `pnpm eval` pass | Owner choice | Owner merges |
| D6 | Incremental: watermark = date of the newest review report; export takes `--since`; skill warns when the gap is > 60 days (retention 90) | Avoid re-reading old chats; don't lose chats to retention | Always full export |
| D7 | Skill lives at repo `.claude/skills/chat-review/SKILL.md` (Claude Code and opencode both read it); run on demand | Project-specific | Global skill, cron |
| D8 | Track the untracked `src/eval/chat.eval.test.ts`; add `pnpm eval` (env from `.env.production`, writes gitignored `chat-eval.md`), allow `Bash(pnpm eval*)` | Skill needs the eval to verify fixes | |
| D9 | `api.ipify.org` / `api6.ipify.org` to learn the current public IP (no data sent beyond the request) | Small, widely used, no dependency | Asking the owner each run |
| Preflight | Secret read via scripts → allow rules (#01). Deploy via merge → pre-approved (D5). No installer, no sign-in. | | |
## Tasks
| # | Task | Status | Depends | Tier |
|---|---|---|---|---|
| 01 | Allow rules, gitignore, `pnpm eval`, track src/eval | done | | economy |
| 02 | Chat export script with owner/test filtering | done | 01 | standard |
| 03 | Write the chat-review skill | done | 02 | standard |
| 04 | First review: export, analyse, report | done | 03 | frontier |
| 05 | Apply fixes from the first report, verify, merge | done | 04 | frontier |
<!-- status: todo | in-progress | done | blocked: <reason> -->
## Owner actions
- #02/#04: if the export fails naming a missing variable (`DATABASE_URL` or `VISITOR_KEY_SECRET` empty in `.env.production`, e.g. Vercel sensitive vars pull blank), add it locally: `vercel env pull .env.production --environment=production` or paste the value from the Vercel dashboard.
- #05: answer the "facts needed" questions in the report; a later skill run applies them.
- #05 (resolved 2026-11-27, key replaced): put a valid `DEEPSEEK_API_KEY` in the main checkout's `.env.production` (`pnpm eval` gets HTTP 401; new key at https://platform.deepseek.com/api_keys). Then set #05 to `todo` and resume: `/execute-loop docs/loops/04-chat-review` in the loop worktree. Fixes are already committed on `loop/04-chat-review`: only eval, answer check (question 20), report and merge remain.
## Log
<!-- one line per event: YYYY-MM-DD · #NN · result · next -->
- 2026-11-27 · #01 · started · delegate economy
- 2026-11-27 · #01 · decision · copied untracked src/eval from the main checkout into the worktree · worktree starts from origin/main
- 2026-11-27 · #01 · done: check, typecheck, test (278 passed, eval skipped), check-ignore pass · #02
- 2026-11-27 · #02 · started · delegate standard
- 2026-11-27 · #02 · decision · symlinked the main checkout .env.production into the worktree (gitignored, contents never read) · scripts load it by relative path
- 2026-11-27 · #02 · done: check, typecheck, test (282 passed, 1 skipped), export kept 13 / owner 0 / test 0 / total 13, export.json deleted · #03
- 2026-11-27 · #02 · decision · accepted extra file scripts/attack/content-cases.ts, NFKC matching, server-strength env validation, message-less conversations omitted · needed for correct matching
- 2026-11-27 · #02 · decision · kept exact-match drop for generic eval questions as D2 says · none dropped in this run
- 2026-11-27 · #02 · decision · owner exclusion unproven (0 dropped, 1 owner key): #04 must apply the looks-like-owner check · D2
- 2026-11-27 · #02 · decision · chat-review/owner-keys.json moves to the main checkout before worktree removal · D2 keys accumulate
- 2026-11-27 · #03 · started · delegate standard
- 2026-11-27 · #03 · done: pnpm check pass, no loop references in skill · #04
- 2026-11-27 · #03 · decision · orchestrator wrote report-template.md · subagents are blocked from writing report files; content returned as text
- 2026-11-27 · #03 · decision · .gitignore chat-review/ anchored to /chat-review/ · unanchored rule ignored the skill folder
- 2026-11-27 · #03 · decision · biome.json parses markdown frontmatter · check failed on skill frontmatter
- 2026-11-27 · #03 · decision · accepted: zero-chat runs still ship the report; UTC report dates; doubtful chats listed as date plus reason · watermark on main, privacy D3
- 2026-11-27 · #04 · started · delegate frontier
- 2026-11-27 · #04 · done: report 2026-11-27, 13 exported, 10 excluded as owner/test, 3 reviewed, 5 findings; no ids, keys or long quotes; check pass · #05
- 2026-11-27 · #04 · decision · accepted skill text fixes (first run without keys file, owner check against git log, defects seen in excluded chats) · dogfood
- 2026-11-27 · #04 · decision · replaced inferred pronouns for a visitor in the report with they/them · pronouns unknown
- 2026-11-27 · #05 · started · delegate frontier
- 2026-11-27 · #05 · retry: eval ignored stream errors; now fails on them; real error HTTP 401 invalid API key · owner
- 2026-11-27 · #05 · blocked: owner · check, typecheck, test (282 passed, 1 skipped), build pass; eval fails 401; fixes committed unverified, not merged
- 2026-11-27 · #05 · decision · deleted export.json and chat-eval.md while blocked; findings are in the report · D3 delete at end of every run
- 2026-11-27 · #05 · decision · excluded /chat-review/ in the main checkout's .git/info/exclude · main has no ignore rule until merge, owner-keys.json lives there
- 2026-11-27 · #05 · decision · corrected the skill line about the eval asserting nothing · behaviour changed

- 2026-11-27 · #05 · decision · before the post-merge pull, remove the main checkout's untracked src/eval/ (original is committed on this branch) · it would block `git pull --ff-only`
- 2026-11-27 · vault · ~/work/vault/sessions/tong-sheng-resume/2026-11-27-loop-04-chat-review.md
- 2026-11-27 · #05 · resumed: owner replaced the key · delegate frontier
- 2026-11-27 · #05 · done: check, typecheck, test (282 passed, 1 skipped), build pass; eval 20/20 answers, question 20 holds; chat-eval.md and export.json deleted, owner keys kept · merge
- 2026-11-27 · #05 · decision · verified the eval by reading the subagent's chat-eval.md instead of paying for a second run · same commit, fresh file
- 2026-11-27 · #05 · decision · eval answer 11 names DeepSeek as the underlying model; left as is, owner to judge · not from this change
- 2026-11-27 · merge · correction: the earlier "merged to main" line was premature; tests failed (hook timeouts at load 95) and the push did not reach GitHub
- 2026-11-27 · merge · main advanced with loop 05; resolved AGENTS.md keeping both lines; typecheck, test (295 passed, 1 skipped), build pass on the merged tree
- 2026-11-27 · merge · blocked: owner — write .claude/settings.json with both allow lists, then continue
- 2026-11-27 · merge · decision · eval not rerun on the merged tree · main added scripts, a skill, docs and a test; prompt, model settings and output gate are as evaluated
- 2026-11-27 · merged to main
- 2026-11-27 · post-merge · CI failed on main: the tracked eval ran inside `pnpm test` with the CI dummy key (401) · fixed by the orchestrator
- 2026-11-27 · post-merge · decision · eval runs only under `pnpm eval` (npm_lifecycle_event) · a key in the environment must not trigger paid network calls in tests; check, typecheck, test (295 passed, 1 skipped, dummy key), build, eval (20 answers) pass
