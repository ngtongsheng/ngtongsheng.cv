---
tier: standard
why: storyboard + narration per chapter in a signed-off style; judgment but bounded by house style
depends: []
---
# 01 Tickets chapters 1-4
## Goal
Verified `video/out/<slug>.{mp4,jpg,vtt}` for these h2 chapters of `src/app/blog/agent-harness-for-support-tickets/article.html`:
- `tickets-01` "The harness is a thin layer on an engine that already ran"
- `tickets-02` "The agent loop is a workflow loop"
- `tickets-03` "The model proposes and code disposes"
- `tickets-04` "People keep the destructive steps, and markets open one gate at a time"
## Context
- Follow `.claude/skills/video/SKILL.md` (workflow + verification gate) and `references/house-style.md` (hard rules).
  Post 1 videos (`video/content/01-*.json` … `11-*.json`) show tone, pacing and narration voice. Presentation follows
  this chapter's own content (loop 10 D113): pick scene kinds by the picture each beat needs; never reuse another
  video's scene sequence. New kind needed: add a builder in `video/kit/scenes/` with tests.
- Python `~/.local/share/video-kit/venv/bin/python`; `npx hyperframes@0.10.15`; never `hyperframes events`; headless
  Chrome only with a throwaway profile (`--user-data-dir` in a temp dir), never the owner's.
- Read the chapter section in full from the article file, including every diagram's SVG `aria-label` and text.
  Every claim and number traces to that chapter; first-person narration (the author speaking).
- After each video passes the gate: commit `video/content/<slug>.json` (+ kit changes) and push the loop branch (D6).
  Outputs in `video/out/` stay there; #05 copies them to `public/`.
## Files to touch
- `video/content/<slug>.json` per chapter (slug per loop D4: prefix + chapter number in the post + short kebab of the title).
- `video/kit/scenes/*` and `video/tests/*` only for a new kind or a defect.
## Steps
1. Per chapter: read in full, storyboard, write narration (60-120 s), `build.py --no-render`, lint, check at settle points, render.
2. Run the skill's verification gate; read every settle-point PNG; fix and re-render any defect.
3. Reconstructed visuals with no source numbers: label "Illustrative" (chart-rules.md) and name them in the report.
4. Commit + push per video.
## Acceptance
- Each MP4: 60-120 s, 1920x1080, video+audio, <= 6 MB; bed >= 25 dB under voice; VTT parses, last cue is the closing line.
- `~/.local/share/video-kit/venv/bin/python -m pytest video/tests` and `pnpm check` pass.
- Report one line per chapter: slug, duration, size, defects fixed, new kinds.
## Out of scope
Embedding, `public/` copies, editing the article, changing house style.
