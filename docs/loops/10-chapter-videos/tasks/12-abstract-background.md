---
tier: frontier
why: art direction call on a calm background plus removing the rider system across several kit files
depends: [11]
---
# 12 Minimal abstract background, rider removed
## Goal
The rider and night parallax are gone. Behind every scene sits a minimal abstract background with subtle, slow
movement that never pulls the eye from the content. The pilot `01-how-i-work` is re-rendered for the owner's fifth review.
## Context
- Owner feedback on the #11 render (verbatim): "ok the rider is not a good idea, doesnt look good. can fall back to some minimal abstract background, with sutle movement without distracting the content".
- Keep from #10/#11: visual scenes, the reworked layers scene (lines, no cards, no arrows, rising dots), camera moves, transitions, word-anchored parts, music bed, palette, 32px label floor, narration.
- Remove (AGENTS.md rule 10, no dead code): `video/tools/capture-rider*`, `video/assets/rider/`, `video/kit/ride.py`, `video/tests/test_ride.py`, rider/stars/moon/hills/road from `video/blocks/stage.html`, ride numbers in `video/kit/compose.py`, the rider-band clamp in `video/assets/motion.js`. Drop the 0.9 canvas scale that only existed for the rider band, unless a scene needs it; re-check type floor and safe margins after.
- Background direction (pick one, record numbers in `video/assets/look.md`): one dark surface from the palette with large, very soft, low-contrast shapes (blurred gradient fields, or a faint slow-drifting line/dot field), drifting a few pixels per second; no hard edges, no recognisable objects, no high-frequency detail. Continuous at root level across cuts. Contrast checks on all diagrams must still pass. Search `hyperframes-registry` (background, gradient, ambient, aurora, mesh) before hand-building.
- Never run `npx hyperframes events`, `share` or `preview --background`. Use `npx hyperframes@0.10.15`. New pip/npm package: blocker. Headless Chrome only with a throwaway `--user-data-dir`.
## Files to touch
- `video/blocks/stage.html`, `video/kit/compose.py`, `video/assets/motion.js`, `video/assets/kit.css`, `video/assets/look.md`; deletions listed above.
## Steps
1. Delete the rider system; keep tests green.
2. Build the abstract background; restore full-size canvas if safe.
3. Rebuild, lint, `check --json`, render, `snapshot --review`; read frames at 0 s, a mid-scene and a transition at full size; fix and re-render.
## Acceptance
- `~/.local/share/video-kit/venv/bin/python -m pytest video/tests` passes; `pnpm check` and `pnpm typecheck` exit 0; `git diff --stat src/` empty.
- `grep -rli rider video/ --exclude-dir=out` returns nothing.
- `npx hyperframes@0.10.15 lint` 0 errors; `check` passes.
- `ffprobe`: video+audio, 1920x1080, 60-120 s, <= 6 MB; VTT parses; bed >= 25 dB under voice.
## Out of scope
Narration, scene content, other chapters.
