# House style

The signed-off styling for every chapter video (owner sign-off after six reviews). These rules enforce styling, not
presentation: a video that breaks one is not done. Exact numbers for every move, field and ease live in
`video/assets/look.md`; colours in `video/assets/palette.md`. Change the look there, not here.

## Presentation follows the content

The pilot (`video/content/01-how-i-work.json`) is a reference for style, never a template. Owner: "it has to be suitable
for the content, not just for the sake of following template ... we only enforce styling, not presentation."

- Design each chapter's scenes from what that chapter says. Openings, closings, scene order and scene count differ per
  chapter when the content differs.
- When the content needs a picture no kind draws (a timeline, a map, a before/after, a funnel, a matrix, a sequence of
  states), build a new kind in `video/kit/scenes/` with tests. Never bend content into an existing kind to match the pilot.
- Avoid repeating another chapter's picture: no stock opening slab stack, no stock "I decide + Friday" close, no
  Friday-centred hub unless the chapter is about what Friday connects to.

## Always

- **Show, don't write.** Every beat is a picture (icon nodes, wires, tokens, counts, or a new visual the content
  needs), not text. Existing kinds: `title`, `hub`, `flow`, `loop`, `tally`, `layers` (camera dive), `fork`, `graph` (dependencies and states), `fields` (counted stores), `matrix` (rows against columns), `meter` (caps filling), `lanes` (steps across tracks), `tree` (nested parts), `converge` (many into one), `cascade` (states checked in order), `pad` (keys and knobs), `dotgrid` (one dot per unit), `dial` (hours and windows), `close`.
  Why: the owner rejected text-led scenes three times.
- **Labels only, each on the part it names.** Why: the voice carries the sentence; the screen carries the picture.
- **Each part lands on the narration word that names it** (`say` anchors, `kit/anchors.py`). Why: picture and voice
  must agree in time or the viewer reads instead of watches.
- **The camera moves.** It reframes onto the part just named, dims named parts, and pulls back to the whole diagram as
  the last frame. Seams are camera moves (push, whip, dip into the close). Why: one continuous film, not a slide deck.
- **One continuous abstract stage** at root level under every scene: dark ground, two soft light fields, slow bokeh,
  drifting slowly enough to go unnoticed. Why: "plain static" was rejected; anything recognisable steals focus.
- **Dark palette from `video/assets/palette.md`**, colour by entity: slot 1 the subject, slot 2 the alternative. Why:
  validated for contrast and colour blindness; one colour means one thing across every video.
- **Kokoro voice `af_heart`**, first-person script, every claim and number traced to the chapter text. Why: local,
  free, consistent voice; the video must not say what the post does not.
- **Site lofi bed** (`public/music/warm-cup-of-coffee.mp3`) barely audible under the voice. Why: owner asked for
  "extremely soft until can't barely hear".
- **WebVTT captions** next to every MP4, last cue = the closing line. Why: readable muted; accessibility.
- **Pick the kind by the beat's job**, and add a builder in `video/kit/scenes/` when none fits. Why: forcing a beat
  into the wrong picture is how text-led scenes come back.
- **Run the verification gate** (SKILL.md) and read the frames before calling a render done. Why: lint and check
  prove wiring, never looks.

## Never

- **A heading plus a sentence or bullets on screen** (any slide-style scene, a heading alone, bullet dots). Why: the
  owner's "presentation slide like sentence" rejection.
- **Cards or boxes wrapping layers or groups.** Why: rejected on the layers scene (D108); floors are lines and nodes.
- **Arrows or chevrons**, orange or otherwise, to show "feeds" or direction. Why: rejected (D108); wires, pulses,
  tokens and rising motes carry direction.
- **A recognisable-object background** (the motor rider, a night ride, scenery, parallax props). Why: rejected (D109);
  the content must stay the focus.
- **A plain static background**, or a hard cut between two worlds. Why: rejected as "plain and boring".
- **Text moving while it is read**, glow, neon, glass cards, icons in circles, mono caps labels, the same entrance on
  every scene, everything fading and sliding up. Why: the banned list in `look.md`; each one reads as template.
- **An invented number or a padded or truncated scene** to hit a runtime. Why: runtime is derived from the narration.

## Numbers

| Rule            | Value                                                       |
| --------------- | ----------------------------------------------------------- |
| Label length    | <= 4 words (the content schema rejects longer)              |
| Reveals         | >= 0.6 s apart, none after 85% of the voice                 |
| Stage drift     | fields <= 7 px/s, bokeh <= 5 px/s                           |
| Closing picture | holds >= 2 s before the final fade                          |
| Voice / bed     | -16 LUFS / -45 LUFS; bed >= 25 dB under (about 28 measured) |
| Output          | 1920x1080, 30 fps, H.264 + AAC, `+faststart`, <= 6 MB       |
| Runtime         | 60-120 s per chapter                                        |
