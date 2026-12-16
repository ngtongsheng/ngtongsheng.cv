---
tier: frontier
why: rendering the site's three.js rider into a video sprite plus a progress-tied parallax background is novel, multi-part work
depends: [10]
---
# 11 Rider parallax background and layers rework
## Goal
Behind every scene, the site's motor rider (scooter with sidecar, `src/island/rider.ts`) rides slowly from left to
right across the whole video, its x position tied to video progress (start at the left edge at 0 s, reach the right
edge at the end). A very simple, slow parallax runs behind it in a dark night setting. The layers scene loses its
cards and orange arrows. The pilot `01-how-i-work` is re-rendered for the owner's fourth review.
## Context
- Owner feedback on the #10 render (verbatim): "the only screen i don like is the layer (i steer) where there are card wrapping the layer, i also don like the orange arrows" and "for the background ... check the home page background https://ngtongsheng.cv/, there is a motor rider, can u make it ride from left to right slowly, like the progress of the video, a very simply slow palarex effect while it ride, u can keep background dark night time".
- The rider is built in three.js (`three@0.187.0`) by `createRider` in `src/island/rider.ts` (depends on `materials.ts` `createPaint`, `shapes.ts`, `terrain.ts`, `village.ts` Records, `wildlife.ts` Cats). Night look: `lookFor`/`phaseFor` in `src/island/time-of-day.ts`. The live site shows it on the home page; look at it there (Chrome or headless) for reference.
- Recommended approach (take a better one if you find it, and report it): a capture script under `video/tools/` that bundles a tiny page with `createRider` (vite is in `node_modules/.bin`; no new deps), renders the rider side-on with an orthographic camera and night lighting on a transparent background, and saves a short wheel/bob cycle as PNG frames (or one PNG plus CSS bob) into `video/assets/rider/`. Commit the PNGs so builds don't depend on the capture. Nothing here may change `src/` or ship to the site.
- Keep from #09/#10: dark palette, grain/vignette, camera moves, transitions, word-anchored parts, music bed, labels <= 4 words, narration unchanged. The rider and parallax replace the drifting light pools and grid floor; keep it calm and night-dark so diagrams stay readable (diagram contrast checks must still pass).
- Rider band: ride along the bottom of the frame (road/ground line), small enough (about 110-160 px tall) that no diagram overlaps it; reserve that band in the scene layout.
- Parallax: 3 layers at most (e.g. stars and moon barely moving; far hills or island silhouettes slow; near road edge faster), all motion a function of timeline time; total horizontal drift slow. The background must be continuous across scene cuts (one root-level layer, not per scene).
- Layers scene: no card/panel wrapping each layer and no orange arrows. Show the four layers as a picture without boxes (e.g. labelled strata or lines with the icons resting on them); show "feeds every session" without arrows (e.g. a soft glow or particles rising from the company layer into the sessions).
- Load first: `hyperframes` (`references/motion.md`, `references/runtimes.md` for 3D if you render live), `hyperframes-registry` (search parallax, background, night, stars before hand-building), our `video` skill and `references/hyperframes-traps.md`.
- Never run `npx hyperframes events`, `share` or `preview --background`. Use `npx hyperframes@0.10.15`. New pip/npm package → blocker.
## Files to touch
- `video/tools/capture-rider.*` (new), `video/assets/rider/` (frames), `video/blocks/stage.html` (background), `video/kit/compose.py`, `video/kit/scenes/layers.py` (+ `base.py` if the safe band needs it), `video/assets/kit.css`, `video/assets/look.md`, tests for new timing logic (rider x as a function of time).
## Steps
1. Capture the rider sprite; read the PNG(s) to confirm it matches the site's rider and reads at night.
2. Build the root-level night parallax + rider layer tied to total duration; reserve the bottom band in scene layouts.
3. Rework the layers scene per the feedback.
4. Rebuild, lint, `check --json`, render, `snapshot --review`; read frames at 0 s, mid, end (rider position) and the layers scene settle point at full size; fix and re-render.
## Acceptance
- `~/.local/share/video-kit/venv/bin/python -m pytest video/tests` passes; `pnpm check` exit 0; `git diff --stat src/` is empty.
- `npx hyperframes@0.10.15 lint` 0 errors; `check` passes on `video/out/01-how-i-work`.
- `ffprobe`: video+audio, 1920x1080, 60-120 s, <= 6 MB; VTT parses; bed still >= 25 dB under the voice.
- Frames: rider at left near 0 s, centre near half, right near the end; no diagram overlaps the rider; layers scene has no cards and no arrows.
## Out of scope
Narration changes. Other chapters. Changing the site's rider.
