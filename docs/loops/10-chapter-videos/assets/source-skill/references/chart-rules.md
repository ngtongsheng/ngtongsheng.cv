# Charts in a video

A data-visualisation skill (e.g. `dataviz`) is the authority on method; load
it before writing chart code. This file is the video-specific delta: what
changes when the chart is a 1080-wide frame that nobody can hover.

## What doesn't apply in a video

- **No hover layer, no tooltip, no table view, no filters.** Nothing is
  interactive. This removes the usual escape hatch for unlabelled values, so
  **direct labels carry more weight than they do on a web page**. If a value
  matters, it's on the mark.
- **No dark-mode pair.** One surface, chosen deliberately; validate against it.
- A contrast WARN can't be relieved by "a table view exists". Fix the colour.

## What still applies, strictly

- Pick the **form** from the data's job before anything else: magnitude → bars;
  change over time → line/area; spread → density; one headline → a hero figure,
  not a chart.
- **One axis.** Never two y-scales.
- **Colour follows the entity, never its rank.** If the subject is blue in
  Exhibit 1, it is blue in Exhibit 4. A bar's colour never changes because it
  got taller.
- Assign categorical hues in **fixed order**, never cycled.
- **Text never wears the data colour.** Values, labels and legends use ink
  tokens; identity comes from a coloured mark *beside* the text.
- Legend present for **≥ 2 series**; none for one (the title names it).
- **Label selectively.** Endpoint, extreme, or the one series the story is
  about; never a number on every point.
- Recessive grid: hairline, solid, one step off surface. Never dashed.
- **Run a palette validator. Never eyeball CVD separation.** For example:
  ```bash
  node scripts/validate_palette.js "#hex,#hex" --mode dark --surface "#<surface>"
  ```

## Your validated palette

Fill this once per brand and surface, and only with values that pass every
validator check:

| Slot | Hex | Use |
|---|---|---|
| surface | `#……` | the one background every chart sits on |
| 1 | `#……` | the subject of the story |
| 2 | `#……` | the alternative being compared against it |
| de-emphasis | `#……` | non-subject bars; a tone, **not** a third categorical slot |
| ink | `#……` / `#……` / `#……` | primary / secondary / muted text |

Two traps that recur with most brand palettes:

- **A light brand accent usually fails as a data mark on a dark surface.**
  Its lightness overshoots the dark-mode band and its contrast against the
  mark next to it collapses. Keep it as a **text accent only** (headline spans,
  kickers) and use a darkened step of the same hue for marks.
- **Check adjacent series under protanopia.** Green next to a light gold or
  yellow can fall to ΔE ≈ 3, effectively identical to a protan viewer. Never
  place such a pair as neighbouring series.

## Mark specs, scaled for 1080px

Web chart specs assume a ~600px-wide chart. Scale by ~2.5× for a 1080-wide
frame; the *proportions* are the spec, not the pixel values.

| Mark | Web spec | Video (888px plot) |
|---|---|---|
| Bar thickness | ≤ 24px | ~72–130px, capped at ~46% of the band |
| Rounded data-end | 4px | 12px, square at the baseline |
| Line | 2px | 5px, round join/cap |
| End marker | ≥ 8px | r = 11, with a surface-coloured ring |
| Area fill | ~10% opacity | 12%: a wash, never a block |
| Surface gap between marks | 2px | 4–5px |

Type inside charts: value labels ~36px/800, axis labels ~27px/700, ticks
~24px/400 with `tabular-nums`, captions ~25px/400. Anything smaller is
unreadable after compression, especially on a phone.

## Honesty rules that matter more on video

A video viewer can't inspect the underlying data, so:

- **Never invent precision.** Source says "roughly three quarters" → render
  `≈75%`. Don't pick 74% and 76% to make two bars look distinguishable.
- **Label reconstructions as such.** If you generated a plausible series
  because the source gave only the summary result, the subtitle says
  *Illustrative*, and you tell the user which scenes those are when reporting.
- Give headroom for labels: reserve ~30% above the tallest mark, or value caps
  collide with the chart title.
- Two labels closer than their combined text width will collide. Separate them
  (one left-anchored, one right-anchored, hugging their own marks), use leader
  lines, or facet; never stack them vertically off their marks.
