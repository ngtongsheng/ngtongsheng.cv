---
tier: frontier
why: architecture of the kit; hyperframes traps pass every linter; palette and timing logic set every later video
depends: [01]
---
# 02 16:9 dark explainer kit
## Goal
`video/` turns `content/<chapter>.json` into a verified 1920x1080 MP4 + poster + VTT with one command.
## Context
- Read `~/.agents/skills/video/SKILL.md` and both references first, fully. `references/hyperframes-traps.md` is mandatory.
- Decisions D88-D96 in `../loop.md`. Load the `dataviz` skill for the palette validator and chart method.
- Check hyperframes 0.10.15 docs (`npx hyperframes@0.10.15 --help`, package README in the npx cache, or GitHub heygen-com/hyperframes) before writing compositions. Do not code from memory.
- Blog fonts: `public/blog/fonts/` (copy into `video/assets/fonts/`, `@font-face` in shared CSS). GSAP served locally from `video/assets/`.
## Files to touch
- `video/build.py` (CLI: `build.py content/<x>.json [--no-render] [--no-tts]`), `video/kit/tts.py`, `video/kit/captions.py`, `video/kit/timeline.py`, `video/kit/scenes.py` (builders per kind), `video/assets/kit.css`, `video/tests/`. Split further if a file passes ~200 lines.
## Steps
1. Content schema: `{slug, title, scenes:[{id, kind, narration, ...kind fields}]}`; validate on load and fail with the scene id.
2. Scene kinds (minimum): `title`, `statement` (one large line + kicker), `bullets` (3-5 reveal), `flow` (boxes + arrows, for pipelines/diagrams), `split` (two columns compare), `close`. Add kinds only if the pilot needs them.
3. TTS per scene via Kokoro `af_heart` to wav; duration from the wav; scene duration = ceil((vo + 0.6)/0.25)*0.25 (trap 3). Cache wavs by narration hash so `--no-tts` and unchanged scenes skip synthesis.
4. One sub-composition file per scene mounted from `index.html` (traps: structure, selectors, media ids). Audio elements carry `id`.
5. Captions: split each narration into cue lines <= 2 lines/84 chars, timed proportionally by characters within the scene's VO span; write `<slug>.vtt`.
6. Render, then `ffmpeg` re-encode to D89 (H.264 CRF tuned to stay <= 6 MB, AAC 128k, `+faststart`); poster JPG from the title card settle point.
7. Dark palette: one surface, ink tokens, 2 accent slots; run the validator in dark mode; record the passing hexes in `video/assets/palette.md` and in the skill's chart-rules "validated palette" table.
8. Tests (pytest, D93 venv): duration quantisation, cumulative starts exact, VTT cue timing/format, schema rejects a bad scene.
9. Smoke: a 3-scene `content/smoke.json` renders, ffprobe shows video+audio, frames read.
## Acceptance
- `~/.local/share/video-kit/venv/bin/python -m pytest video/tests` passes.
- `npx hyperframes@0.10.15 lint` 0 errors on the smoke build; `inspect --at <settle points>` clean.
- `ffprobe` on smoke MP4: `video` and `audio`, 1920x1080. Settle-point PNGs extracted and read; defects listed and fixed.
- `pnpm check` still passes (kit is outside the Next build).
## Out of scope
Chapter scripts (#03+). Embedding. Music.
