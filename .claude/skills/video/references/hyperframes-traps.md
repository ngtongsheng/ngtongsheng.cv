# hyperframes traps

Bugs that cost real debugging time on hyperframes kits. Most pass every
automated check, which is exactly why they're written down. The kit
(`video/kit/compose.py`, `video/kit/timeline.py`) already handles them; read
this before changing the kit or adding a kind.

## The three that pass every linter

### 1. `<audio>` without an `id` renders SILENT

The renderer discovers media elements by `id`. An `<audio class="clip" data-start=…>`
with no `id` is skipped, and the MP4 comes out mute, while the layout pass of `check`
reports nothing because it only measures layout.

`lint` does catch it (`media_missing_id`), so **never skip lint**, and always
confirm the audio stream survived:

```bash
ffprobe -v error -show_entries stream=codec_type -of csv=p=0 out.mp4   # want: video AND audio
```

### 2. Never grow bars with GSAP `scaleY` + `svgOrigin`

Tweens on `svgOrigin` conflict across sibling bars (lint hints at it as
`overlapping_gsap_tweens` on `__unresolved__`). The end state is not identity:
every bar ends up **translated up by its own height**, floating off the
baseline with its value label stranded at the bar's bottom edge.

`lint` and `check` both pass; neither reads painted SVG geometry.

Fix: write the mark's geometry once and never transform it. Animate a **clip
rect** instead, one `<clipPath>` per bar, tweened with `attr`:

```js
tl.fromTo(
  el,
  { attr: { y: +el.dataset.base, height: 0 } },
  {
    attr: { y: +el.dataset.y, height: +el.dataset.h },
    duration: 0.8,
    ease: "power3.out",
  },
  at + i * step,
);
```

Horizontal bars: same idea, tween the rect's `width` from 0.

### 3. Float drift makes adjacent clips overlap

Cumulative starts built by adding 2-dp durations produce `121.24000000000001`,
which lint rejects as `overlapping_clips_same_track`.

Quantise each scene's duration **up to 1/4 s**. Quarters are exact in binary,
so every cumulative start stays exact:

```python
dur = math.ceil((vo_duration + tail_pad) / 0.25) * 0.25
```

## Multi-scene structure (non-negotiable)

- **Each scene must be its own sub-composition file**, mounted from `index.html`:

  ```html
  <div data-composition-id="sN" data-composition-src="compositions/sN.html"
       data-start data-duration data-track-index="1" data-width data-height></div>
  ```

  Plain `.clip` divs under one root timeline do **not** hide: past scenes
  accumulate and bleed. Inline sub-comps (no `src`) also fail: only the first
  one's timeline gets seeked.
- Scene file shape: `<template id="sN-template">` wrapping a div with
  `data-composition-id` / `data-width` / `data-height` / `data-duration`.
- **Timeline times are scene-local (0-based).** `data-start` lives only on the
  host div in `index.html`.
- Sub-comps render **isolated**: shared CSS goes in `assets/*.css` and must be
  `<link>`ed _inside every scene file_ (`../assets/…`), and the GSAP `<script>`
  must be included in every file. Nothing can be hoisted to a parent scope;
  helper functions get inlined into each scene.
- Scenes on the same track must not time-overlap (lint error). Back-to-back is
  a hard cut; do crossfades inside each scene's own timeline.

## Selectors

The scene root carries `data-composition-id`, **not** an HTML `id`. So
`#sN .row` matches nothing and those elements stay at their initial
`opacity: 0`: invisible, with no error. Use a unique child class or id
_without_ the `#sN` ancestor prefix.

## Fonts

`google_fonts_import` and `font_family_without_font_face` are lint **errors**.
Download woff2 locally and declare `@font-face` in the shared CSS. Fetch
`fonts.googleapis.com/css2` with a Chrome UA, one weight per request, to map
the woff2 URLs.

## Harmless warnings

`gsap_studio_edit_blocked` and `studio_missing_editable_id` only mean the
visual Studio can't drag-edit those elements. Ignore them for a code-driven
project.

## Useful commands

```bash
npx hyperframes@0.10.15 lint video/out/<slug>                     # wiring; 0 errors required
npx hyperframes@0.10.15 check video/out/<slug> --at <settle points>  # lint + runtime + layout + contrast
npx hyperframes@0.10.15 preview                                    # live studio
```

`inspect` is deprecated in 0.10.15; use `check`. Pass the settle points
`build.py` prints (one per scene, after everything has landed), not the default
even spread, or you sample mid-animation and miss collisions that only exist in
the final state.

Neither command proves the video looks right. Always extract frames from the
finished render and look at them.
