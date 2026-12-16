---
tier: frontier
why: art direction and motion system for all 11 videos; owner rejected the first look as slide-like
depends: [08]
---
# 09 Motion and design pass, re-render pilot
## Goal
The kit produces films, not slides: a living background, real transitions between scenes, kinetic type and camera
moves, with an extremely soft lofi bed. The pilot `01-how-i-work` is re-rendered with the same content, ready for the owner's second review.
## Context
- Owner feedback on the pilot (verbatim): "the content itself is fine, but the motion and presentation look pretty much like a presentation slide, the background is also pretty plain and boring".
- Load and follow before designing: `hyperframes` skill (`references/motion.md`, `references/look.md`, `references/types/explainer.md`, `references/review.md`), `hyperframes-registry` (search the catalog before hand-building any transition, background, kinetic-type or camera block; `npx hyperframes@0.10.15 catalog --json <words>`; `add` installs editable source), and our `video` skill + `references/hyperframes-traps.md`.
- Never run `hyperframes events` (owner declined the usage note). Use `npx hyperframes@0.10.15`, not the skill's `plugin-cli.mjs` if their versions differ.
- Keep: dark cinematic palette family (D90, validated slots in `video/assets/palette.md`), 1920x1080, Kokoro voice, VTT, scene content and narration of `video/content/01-how-i-work.json` (owner: content is fine). Change look and motion only.
- Music (D104): `public/music/warm-cup-of-coffee.mp3` (116 s lofi loop, the site's own track). Mix it barely audible: about 30 dB under the voice (target bed around -45 LUFS integrated with voice around -16 LUFS), 1.5 s fade in and out, looped if the video is longer than the track. Use `npx hyperframes@0.10.15 normalize-audio` / `audio` to measure, or ffmpeg loudnorm in `kit/render.py`.
## Files to touch
- `video/kit/scenes.py`, `video/kit/compose.py`, `video/kit/render.py`, `video/assets/kit.css`, registry blocks under `video/assets/` or a `video/blocks/` dir. Split files that pass ~200 lines. Tests for any new timing or audio logic in `video/tests/`.
## Steps
1. Read the references; write a short art direction in `video/assets/look.md` (background treatment, transition grammar, type motion, camera, pacing numbers per `spec.md` style: every adjective a number).
2. Pick registry blocks for: background (subtle motion, texture or grain, depth), scene transitions, kinetic type for titles and statements, camera push/punch-in on diagrams. Install them as editable source.
3. Rework the scene builders so every scene kind uses the art direction. No scene may hold a static frame longer than about 2 s without some motion (background, camera or element).
4. Add the music bed to the mix in render; confirm with ffprobe and loudness measurement that the voice dominates and the bed is present but barely audible.
5. Re-render the pilot; `check --json` with zero errors; `snapshot --review` and `references/review.md` → `video/out/01-how-i-work/REVIEW.md`; read settle-point frames and mid-transition frames at full size; fix and re-render.
## Acceptance
- `~/.local/share/video-kit/venv/bin/python -m pytest video/tests` passes.
- `npx hyperframes@0.10.15 lint` 0 errors and `check` passes on `video/out/01-how-i-work`.
- `ffprobe`: video+audio, 1920x1080, 60-120 s, <= 6 MB. VTT parses (`ffmpeg -v error -i x.vtt -f webvtt -y /dev/null`).
- Loudness: report voice-only vs bed-only integrated LUFS (bed at least 25 dB quieter).
- Report: path, duration, size, registry blocks used, defects found and fixed. `pnpm check` exit 0.
## Out of scope
Changing narration or scene content. Other chapters.
