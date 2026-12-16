---
tier: frontier
why: turning text beats into visual metaphors is art direction and judgment across every scene kind
depends: [09]
---
# 10 Visual scenes: show, don't write
## Goal
No scene in the pilot reads as a slide sentence. Every beat that can be shown is shown (icons, illustrated nodes,
animated diagrams, counters, connections); on-screen text is reduced to short labels (<= 4 words) that support the
picture. Narration and content stay the same. The pilot `01-how-i-work` is re-rendered for the owner's third review.
## Context
- Owner feedback on the #09 render (verbatim): "i still see this presentation slide like sentence? can make everything more visual whenever it makes senses?" Their screenshot: scene "Friday, my assistant agent" with a single bullet line "Knows me, my team and my work" under a heading, empty space between.
- Keep everything #09 built (background, transitions, camera, word-anchored timing in `kit/anchors.py`, music bed, palette, look.md). This task changes what the scenes draw.
- Load first: `hyperframes` skill (`references/types/explainer.md`, `references/film.md` for kinetic type, `references/motion.md`), `hyperframes-registry` (search before hand-building: icons, kinetic type, connectors, diagrams, counters), `media-use` (free local icons and images only; no HeyGen paid media, no sign-in), our `video` skill.
- Never run `npx hyperframes events`, `share` or `preview --background`. Use `npx hyperframes@0.10.15`. New pip package → blocker.
## Files to touch
- `video/content/01-how-i-work.json` (scene kinds and labels; narration unchanged), `video/kit/scenes.py` (split into `video/kit/scenes/` per kind if it grows), `video/kit/content.py`, `video/assets/kit.css`, `video/assets/icons/` (SVGs with licence noted), `video/assets/look.md`, tests for new schema or timing logic.
## Steps
1. Storyboard pass: for each of the 7 scenes write one line in `look.md`: what the viewer SEES while the voice speaks. Prefer: a central subject (e.g. Friday as an icon/avatar node) with things it knows orbiting or connecting in as they are named; processes as moving tokens along paths; numbers as counters; comparisons as two visual groups.
2. Replace or retire `bullets` and `statement` as text-first kinds. Add visual kinds (e.g. `hub` subject + satellites, `pipeline` with a moving token, `stat` counter) as needed; text becomes labels on the picture, anchored to the narration word that names it.
3. Headings: shorter, or dropped where the picture and voice already say it. No heading may sit alone for more than ~0.5 s.
4. Rebuild, lint, `check --json`, render, `snapshot --review` + `references/review.md`, read settle-point and mid-scene frames at full size; fix and re-render.
## Acceptance
- `~/.local/share/video-kit/venv/bin/python -m pytest video/tests` passes; `pnpm check` exit 0.
- `npx hyperframes@0.10.15 lint` 0 errors; `check` passes on `video/out/01-how-i-work`.
- `ffprobe`: video+audio, 1920x1080, 60-120 s, <= 6 MB; VTT parses (`ffmpeg -v error -i x.vtt -f webvtt -y /dev/null`); bed still >= 25 dB under the voice.
- No frame at any settle point shows a sentence-length text line (> 6 words) as the main element. Report the per-scene "what you see" list.
## Out of scope
Narration changes. Other chapters.
