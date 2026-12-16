---
tier: frontier
why: sets the visual and narrative bar the owner signs off; diagram-heavy chapter needs judgment
depends: [02]
---
# 03 Pilot: chapter 1
## Goal
`video/out/01-how-i-work.{mp4,jpg,vtt}` for "How I work: one dashboard on top of a company foundation", verified and ready for owner review.
## Context
- Source: that h2 section of the post (after loop 09: `src/app/blog/how-i-automate-my-work/`; find the article file). Read it in full, including its figures.
- Follow the `video` skill Path B + Verification. D87 (60-120s, first person, every claim traces to the text), D90, D96.
## Files to touch
- `video/content/01-how-i-work.json`; kit files only if a defect or missing kind demands it (add tests for logic changes).
## Steps
1. Storyboard: one scene per beat of the chapter; rebuild its diagram(s) with `flow`/`split`. Write narration in the owner's voice as the post uses it.
2. Build `--no-render`, lint, inspect at settle points; render; ffprobe; extract and read one PNG per scene at full 1920 when anything looks off.
3. Fix every defect and re-render. Listen-check: VO not truncated, closing line present (last cue in VTT).
## Acceptance
- MP4 60-120 s, 1920x1080, video+audio, <= 6 MB; VTT parses (`ffmpeg -v error -i x.vtt -f webvtt -y /dev/null` exits 0).
- Report in loop.md log: path, duration, size, defects fixed. Then set #04 to `blocked: owner sign-off` and park.
## Out of scope
Other chapters. Embedding.
