---
tier: frontier
why: multi-shot camera choreography synced to narration plus a background effect; judgment on pacing
depends: [12]
---
# 13 Layers as a camera dive; slow blur in the background
## Goal
The layers scene becomes a camera dive: one layer at a time full screen, top to bottom, then a pull-back showing all
four stacked. The background gains a subtle blur effect that moves very slowly. Pilot re-rendered for the owner's sixth review.
## Context
- Owner feedback on the #12 render (verbatim): "still not fully satisfy with the i steer layer part any other options?" and "make some sutle blur effect that move very slowly?". Owner picked "Camera dive" from: isometric stack, concentric rings, foundation build, camera dive.
- Camera dive spec:
  - Shot 1 Me: "I steer", large icon. Shot 2 Personal: AI dashboard, Sessions, Terminal, Work folder. Shot 3 Git: Plans, Graphs, Journals. Shot 4 Company: Skills, Hooks, Connectors, Managed rules, Runtime.
  - Each shot fills the frame, icons large (well above the 32px label floor), parts landing on the narration words that name them (`kit/anchors.py`).
  - Camera travels downward between shots (continuous move, not cuts), then pulls back to show all four layers stacked small; on "feeds every session" the existing rising dots run up from Company through the stack.
  - Shot lengths come from the narration timing; if one layer's words are very short, hold the shot at least ~1.5 s.
  - No cards, no orange arrows (D108 still holds).
- Background blur: on the #12 abstract stage, add soft blurred shapes (out-of-focus, bokeh-like or blurred gradient blobs) at very low opacity, drifting very slowly (a few px/s, long periods), never sharp, never in front of content. Contrast checks must still pass. Keep within the 6 MB budget (static grain trade-off from #09 applies; prefer large soft shapes over per-frame noise).
- Keep everything else from #12. Narration unchanged.
- Never run `npx hyperframes events`, `share` or `preview --background`. Use `npx hyperframes@0.10.15`. No new packages. Headless Chrome only with a throwaway `--user-data-dir`.
## Files to touch
- `video/kit/scenes/layers.py`, `video/assets/motion.js` (camera path), `video/blocks/stage.html`, `video/assets/kit.css`, `video/assets/look.md`, `video/content/01-how-i-work.json` only if the scene schema needs it; tests for new timing logic.
## Steps
1. Build the dive: four shots + pull-back, timed to narration anchors.
2. Add the slow blur layer to the stage.
3. Rebuild, lint, `check --json`, render, `snapshot --review`; read frames for each shot, mid-camera-move and the pull-back at full size; fix and re-render.
## Acceptance
- `~/.local/share/video-kit/venv/bin/python -m pytest video/tests` passes; `pnpm check`, `pnpm typecheck` exit 0; `git diff --stat src/` empty.
- `npx hyperframes@0.10.15 lint` 0 errors; `check` passes.
- `ffprobe`: video+audio, 1920x1080, 60-120 s, <= 6 MB; VTT parses; bed >= 25 dB under voice.
- Report shot timings (start/end per shot) and the blur layer's numbers.
## Out of scope
Other scenes' layouts, narration, other chapters.
