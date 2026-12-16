---
tier: frontier
why: Judgment-heavy analysis of real conversations against the profile and prompt
depends: [03]
---
# 04 First review: export, analyse, report
## Goal
First review report (today's date; now kept in the gitignored `chat-review/reports/`) written by following the skill phases 1-5.
## Context
- Follow `.claude/skills/chat-review/SKILL.md` phases 1-5 exactly; this run is unattended, so doubtful
  owner/test chats are excluded and listed (no questions to the owner).
- No earlier report exists, so export everything (no `--since`).
- Note where the skill was unclear or wrong; fix the skill text in this task (that is the point of the dogfood).
## Files to touch
- the review report `<date>.md` (new)
- `.claude/skills/chat-review/SKILL.md` (only if the run exposed gaps)
## Steps
1. Run phases 1-5.
2. If export fails for a missing variable: mark this task `blocked: owner action` and stop; #05 is then blocked too.
3. If zero real conversations: write the short report, mark #05 done as no-op in the log.
## Acceptance
- Report exists, follows the template, contains no conversation IDs, visitor keys or quotes over ~10 words.
- Every finding has a fix type and a proposed fix.
- `chat-review/export.json` is kept only until #05 finishes (#05 deletes it); it must remain gitignored
  (`git status` shows no chat-review files).
## Out of scope
Applying fixes (#05).
