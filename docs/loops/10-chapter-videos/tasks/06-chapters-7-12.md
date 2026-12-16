---
tier: frontier
why: storyboarding visual metaphors per chapter in the signed-off style is judgment work (D112)
depends: [05]
---
# 06 Chapters 7-10 and 12
## Goal
Verified `video/out/NN-<slug>.{mp4,jpg,vtt}` for:
- 07 "Work that has to prove it is done"
- 08 "One goal, many loops"
- 09 "A memory that outlives the session"
- 10 "Everything that needs me, in one place"
- 12 "What still goes wrong, and what catches it"
## Context
- Follow `.claude/skills/video/SKILL.md` and `references/house-style.md` (hard rules). The signed-off pilot `video/content/01-how-i-work.json` is the reference for tone, pacing and scene use. Match it.
- Verification per the skill; kit venv `~/.local/share/video-kit/venv`; `npx hyperframes@0.10.15`; never `hyperframes events`; headless Chrome only with a throwaway profile. A chapter may need a new visual kind: add it to `video/kit/scenes/` with tests. Chapter text: the post's article file (see #03 Context).
## Files to touch
- `video/content/NN-<slug>.json` per chapter (slug: short kebab of the title). Kit changes only for a defect; add a test if logic changes.
## Steps
1. Per chapter: read the section in full, storyboard, write narration (60-120 s), build, lint, inspect, render, ffprobe, read settle-point PNGs, fix, re-render.
2. Keep any reconstructed visual labelled "Illustrative" (chart-rules) and name it in the report.
## Acceptance
- Each MP4 60-120 s, 1920x1080, video+audio, <= 6 MB; each VTT parses; last cue is the closing line.
- Log one line per chapter: path, duration, size, defects fixed.
## Out of scope
Embedding. Changing the look signed off in #04.
