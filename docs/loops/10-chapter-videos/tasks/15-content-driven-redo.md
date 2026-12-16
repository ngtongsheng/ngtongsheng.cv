---
tier: frontier
why: re-storyboarding six chapters from their content, likely with new visual kinds; judgment-heavy
depends: [06]
---
# 15 Content-driven redo of chapters 2-7
## Goal
Chapters 2-7 are re-storyboarded from their own content, not the pilot's structure. Each has chapter-specific opening
and closing pictures and uses new visual kinds where the content calls for them. Re-rendered, verified, and each
finished video copied to `public/blog/video/`.
## Context
- Owner (verbatim): "chapter 1 video is just a reference, it is not a hard rule template that we must follow exactly, it has to be suitable for the content, not just for the sake of following template, if new visualisation is needed for a content, we should u it, not, force it to follow template. we only enforce styling, not presentation". Trigger: "why chapter 2 video so similar to chapter 1?"
- Rules: `.claude/skills/video/SKILL.md` and `references/house-style.md` (section "Presentation follows the content"). Styling stays hard; presentation is free.
- Current state: every chapter 2-7 opens with the pilot's slab-stack title and closes with an "I decide + Friday" pair; ch2 repeats ch1's Friday hub. Chapters 8-12 from #06 were made under the corrected rule; read them to see what changed.
- Keep narration unless a picture needs a word anchor reworded; every claim still traces to the chapter text.
- Never run `npx hyperframes events`, `share` or `preview --background`. `npx hyperframes@0.10.15`. No new packages. Headless Chrome only with a throwaway profile.
## Files to touch
- `video/content/0[2-7]-*.json`; new kinds in `video/kit/scenes/` + `video/kit/content.py` + tests; `video/assets/kit.css`; `video/assets/look.md` kind list; `public/blog/video/0[2-7]-*.{mp4,jpg,vtt}`.
## Steps
1. Per chapter: list its ideas, decide the one signature picture, the opening and the close that only this chapter could have; then the scenes.
2. Build new kinds where needed (tests). If kit code changes, rebuild 01 and 08-12 with `--no-render` and re-render any whose scenes changed.
3. Per chapter: build, lint, check, render, ffprobe, VTT, read frames; copy outputs to `public/blog/video/`.
## Acceptance
- `~/.local/share/video-kit/venv/bin/python -m pytest video/tests` passes; `pnpm check` exit 0.
- For each of 02-07: lint 0 errors, check passes, video+audio 1920x1080, 60-120 s, <= 6 MB, VTT parses, bed >= 25 dB under.
- No two chapters share the same opening or closing picture (report each chapter's opening and closing in one line).
## Out of scope
Chapter 1 (signed off). Embedding (#07).
