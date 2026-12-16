---
name: video
description: Generates a narrated video from a source (a product or feature URL or brief, or a long research article). Routes between two local hyperframes kits (a short fixed-length promo vs a content-driven data-viz explainer), then builds, renders and frame-verifies. Use when asked to make a video, promo or explainer, or to "turn this article/page into a video".
---

# Video

This skill picks one of two starter kits, drives it, and refuses to call a
render "done" until frames have been looked at.

**Never hand-author a fresh hyperframes project when a kit fits.** Both kits
encode gotchas that cost real debugging time (see
`references/hyperframes-traps.md`). Starting from scratch re-earns those bugs.

## Kits

Set these once for your machine:

- `$PROMO_KIT`: a config-driven promo project. Provides `generate.py`, a
  fixed six-scene 58s timeline, TTS voiceover, and `content/example.json` as
  the shape reference.
- `$EXPLAINER_KIT`: a storyboard-driven explainer project. Provides
  `build.py` (one builder per scene `kind`), `content.json`, TTS per scene,
  and a shared `assets/` folder with local fonts and CSS.

Both use a project-local `.venv` and a pinned `npx hyperframes@<ver>`. If a
kit is missing, say so and offer to scaffold it; do not improvise one mid-task.

## Step 0: Route

Classify the source, not the vibe of the request.

- **Does the source carry charts, exhibits, or a numbered argument?** →
  explainer. Recreating those charts *is* the deliverable; a promo template
  flattens them into big-number cards and loses the argument.
- **Would a fixed 58s truncate it?** → explainer. Its runtime is derived from
  narration, so it can't truncate.
- **Is it one product with one call to action?** → promo. Don't spend the
  explainer's build cost on six slides of copy.

Ambiguous, or the user asked for something neither covers (16:9, captions over
existing footage, a logo sting)? **Ask before building.** Aspect ratio and
chart treatment change the whole design, and a wrong guess wastes a full render.
For sub-10s motion pieces prefer a motion-graphics skill if one is installed.

## Path A: Promo kit (short, fixed length)

Config-driven; the structure is fixed and you only supply copy.

1. Read `$PROMO_KIT/content/example.json` as the shape reference.
2. Write `content/<slug>.json`. Six scenes: **s1** hook · **s2** breadth
   (integer count-up + chips) · **s3** label/value rows · **s4** detail (hero
   stat + rows) · **s5** price + bullets · **s6** CTA. Lists take any count.
3. `.venv/bin/python generate.py content/<slug>.json`
4. Frame-verify (see Verification below).

Constraints to design within, not fight:

- **Timeline is fixed at 58s** → keep the spoken script **~50–55s**. A longer
  voiceover is silently truncated at the end, cutting your closing line. Check
  the reported voiceover duration against 58s every run.
- **s2's count-up is an integer with a hardcoded `+`** ("56+"). It cannot render
  "84%" or "$2.2M". Pick a stat that reads naturally as `N+`, or use another scene.
- **Only `title`/`heading` fields accept HTML.** Everything else is escaped, so
  `A&amp;B` renders as the literal `A&amp;B`. Write `A&B`.
- `--no-tts` reuses the voiceover (no API spend) when you only touched visuals.

## Path B: Explainer kit (content-driven length)

Storyboard first, from the source's real structure: intro, each finding, each
exhibit, conclusion. One scene per beat. Then:

1. Read the source **in full** (ask your fetch tool for a faithful
   transcription, not a summary; you need exact numbers and every exhibit caption).
2. Write `content.json`: per scene an `id`, `kind`, `narration`, and its numbers.
   **Every number must trace to the source.** If the source says "roughly three
   quarters", render `≈75%`; never invent a precise figure to make a bar look
   authoritative.
3. Pick a `kind` per scene by the data's job: `title`, `growth`, `versus`,
   `lines`, `columns`, `outcomes`, `decay`, `bars_h`, `dist`, `close`. Add a new
   builder in `build.py` if none fits; don't force data into the wrong form.
4. Read `references/chart-rules.md` **before writing any chart code**, and load
   a data-visualisation skill (e.g. `dataviz`) for the full method and a palette
   validator if one is installed.
5. `.venv/bin/python build.py --no-render`, then `hyperframes lint` and
   `hyperframes inspect --at <one settle point per scene>`. Both must be clean
   before you spend a render.
6. `.venv/bin/python build.py`, then frame-verify.

Runtime is **derived, never set**: each scene is `narration_tts_duration +
tail_pad`, quantised up to 1/4s. If the total comes out too long, tighten the
narration or the director's-note pace. Never pad or truncate scenes to hit a
number.

## Verification: not optional

`lint` and `inspect` prove the composition is **wired**. They do not prove it
**looks right**: neither reads painted SVG geometry, so a chart whose marks are
drawn in the wrong place passes both. A silent render passes `inspect` too.

Every render, without exception:

```bash
ffprobe -v error -show_entries stream=codec_type -of csv=p=0 <out.mp4>   # expect video AND audio
mkdir -p /tmp/frames
for t in <one settle point per scene>; do
  ffmpeg -v error -ss $t -i <out.mp4> -frames:v 1 -vf scale=430:-1 /tmp/frames/$t.png
done
```

Then **read the PNGs**. A settle point is `scene_start + scene_duration - 1.0s`,
after everything has animated in. Crop to full resolution
(`-vf "crop=1080:1000:0:520"`) when something looks off at thumbnail scale;
small previews hide label-on-mark collisions.

Look for: marks sitting on their baseline, labels clear of marks and of each
other, no text overflowing its container, no literal HTML entities, the closing
line present. Fix and re-render rather than shipping with a known defect.

## Reporting

Give the absolute output path, duration, dimensions, size, and whether there's a
music bed. State what you verified and how. Name every defect you found and
fixed; that's the evidence the render was actually checked.

Rendering is local and silent; **nothing is published or posted**. Sharing the
video anywhere is a separate, explicitly confirmed step.

## References

- `references/hyperframes-traps.md`: bugs that pass every linter. Read before debugging.
- `references/chart-rules.md`: chart forms, validated colour, mark specs for video.
