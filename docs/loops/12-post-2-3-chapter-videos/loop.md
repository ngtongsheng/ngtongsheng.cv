# Loop 12: Chapter videos for posts 2 and 3
Orchestrator: standard
## Goal
Every content chapter of `/blog/agent-harness-for-support-tickets` (7) and `/blog/how-our-agentic-setup-works` (6)
has a 60-120 s narrated 16:9 video from the loop 10 kit, embedded click-to-play under its h2 exactly like post 1.
13 videos, frame-verified, merged to main and pushed.
## Decisions
| ID | Decision | Why | Rejected |
|---|---|---|---|
| D1 | 13 videos: every content h2 in both posts; "What the colours mean" skipped in both | Owner pick; loop 10 rule (D86) | One overview per post |
| D2 | Same kit (`video/`), video skill, house style and verification as post 1. Presentation follows each chapter's content (loop 10 D113): no copying another video's scene structure | Owner: "follow page 1 video" | New look |
| D3 | No owner review gate. Orchestrator reads every settle-point frame; merge on the D102 bar | Owner pick; style signed off in loop 10 | Pilot per post; review all before merge |
| D4 | Slugs `tickets-NN-<kebab>` and `setup-NN-<kebab>` (NN = chapter order in the post, 01-based); files flat in `public/blog/video/` | No clash with post 1's `NN-` slugs; embed paths stay flat like post 1 | Subfolders per post |
| D5 | MP4s stay in git (~54 MB now, ~120 MB after). #05 adds a debt row: move videos to blob/CDN once `public/blog/video` passes 200 MB | Consistency with post 1; no file near GitHub's 100 MB limit | Blob storage now |
| D6 | Commit + push the loop branch after each finished video | Owner rule: work resumes on another machine | Commit per task |
| D7 | Video tasks on standard (loop 10 D114 precedent); orchestrator standard | Usage; style already signed off | Frontier per video |
| D8 | Staged scroll-spy work in the main checkout (`src/app/blog/scroll-spy.tsx`, `layout.tsx`, `post.css`) is out of scope; the worktree branches from origin main without it. Merge must not touch or commit it | Owner's separate WIP | Fold it in |
| Preflight | Push to main allowed (`Bash(git push origin HEAD:main)` in ~/.claude/settings.json); kit venv present at `~/.local/share/video-kit/venv`, no installers; headless Chrome only with a throwaway profile; no secrets, no sign-ins | | |
## Tasks
| # | Task | Status | Depends | Tier |
|---|---|---|---|---|
| 01 | Tickets chapters 1-4: script, render, frame-verify | done | - | standard |
| 02 | Tickets chapters 5-7 | done | - | standard |
| 03 | Setup chapters 1-3 | done | - | standard |
| 04 | Setup chapters 4-6 | done | - | standard |
| 05 | Embed 13 videos, debt row, browser pass, merge | done | 01, 02, 03, 04 | standard |
<!-- status: todo | in-progress | done | blocked: <reason> -->
## Owner actions
None before execution. After merge: watch a few videos on the live posts.
## Log
<!-- one line per event: YYYY-MM-DD · #NN · result · next -->
2026-12-06 · plan · loop written · /execute-loop docs/loops/12-post-2-3-chapter-videos
2026-12-06 · #01 · in-progress · delegated standard
2026-12-06 · #01 · decision · slug suffixes thin-layer, agent-loop, model-proposes, people-and-gates · D4 fixes only prefix
2026-12-06 · #01 · decision · cascade order and tickets-04 graph chain follow narration, not diagram order · legibility; sentences all from source
2026-12-06 · #01 · done · 4 videos 66-114 s, 4.3-5.5 MB; pytest 161 pass; pnpm check 0 errors (2 pre-existing post.css warnings); frames read · #02
2026-12-06 · #02 · in-progress · delegated standard
2026-12-06 · #02 · decision · tickets-05..07 map to article chapters 4-6 (tickets-01 covers the unnumbered 00 section) · chapter order in post
2026-12-06 · #02 · decision · layers builder requires `feeds` though schema marks it optional (layers.py:46); used flow+matrix, no kit patch · #05 logs it in debt.md
2026-12-06 · #02 · done · 3 videos 68-89 s, 4.8-5.9 MB; pytest 170 pass; pnpm check 0 errors; frames read · #03
2026-12-06 · #03 · in-progress · delegated standard
2026-12-06 · #03 · decision · setup-01 covers the unnumbered 00 section (same as tickets-01); some source details left unseen to stay under 120 s · D1/D4 chapter order
2026-12-06 · #03 · decision · kit limits: layers large-tile tags cross the stratum line; lane-step tags sit under the step line. Tags dropped, no kit patch · #05 logs it in debt.md
2026-12-06 · #03 · done · 3 videos 70-115 s, 4.5-5.2 MB; pytest 179 pass; pnpm check 0 errors; frames read · #04
2026-12-06 · #04 · in-progress · delegated standard
2026-12-06 · #04 · verify fail · setup-04 blank 59-64.5 s (first fork node waits for its narration word); sent back to same agent incl. setup-05/06 scan
2026-12-06 · verify · decision · new bar: no blank screen run >= 2.5 s (edge-density scan at 2 fps). Over bar in done tasks: tickets-06, setup-01, setup-02, setup-03 · fix pass after #04, content-side only
2026-12-06 · verify · decision · post 1 videos have the same blanks (03: 12 s, 10: 10.5 s); out of scope · #05 logs debt row
2026-12-06 · #04 · decision · setup-06 meter shows scrubbed counts with a few names and phones left in the source; kit counter reads cap minus value · source numbers spoken verbatim
2026-12-06 · #04 · decision · kit gotcha: a scene's first part waits for its anchor word, anchors < 1 s (FIRST_PART) skip to a later repeat, words < 3 letters never match · open each scene by naming its first part
2026-12-06 · #04 · done · setup-04..06 75-103 s, 5.3-5.5 MB; blanks <= 2 s; pytest 188 pass; pnpm check 0 errors · gap-fix pass on tickets-06, setup-01..03
2026-12-06 · verify · decision · gap fix: narration reordered so each scene names its first part 1.2-1.7 s in (tickets-06 s2 opener lightly reworded, same facts) · all 13 videos now <= 2 s blank runs; pytest 188 pass; pnpm check 0 errors
2026-12-06 · #05 · in-progress · delegated standard
2026-12-06 · #05 · decision · fixed 22 CSP-blocked inline font-size styles already on main in the tickets article (11 dropped as default 14px, 11 to fs-12/13/19 classes in post.css) · 0-CSP bar; post.css edit is beside the fs-* block, away from scroll-spy WIP
2026-12-06 · #05 · browser pass · headless Chrome, throwaway profile, `next start` build on :3123, 1280 and 375 px, both posts: 7/7 and 6/6 posters load; video 2 per post plays with sound and captions (19 and 27 cues); 0 console lines incl. 0 CSP; no horizontal scroll; 375 px screenshot read
2026-12-06 · #05 · done · pnpm check/typecheck/test (359 pass)/build + pytest 188 pass; public copies match renders; 7 and 6 <video> tags; curl 200 video/mp4 from subagent run (orchestrator server re-check denied by classifier); public/blog/video 117 MB
2026-12-06 · vault · ~/work/vault/sessions/tong-sheng-resume/2026-12-06-loop-12-post-2-3-chapter-videos.md
2026-12-06 · merged to main
