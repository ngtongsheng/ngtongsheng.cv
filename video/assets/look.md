# Look and motion

Art direction for every chapter video. Owner feedback on the first pilot: "like a presentation
slide... the background is also pretty plain and boring". So the kit shoots a film: one stage that
never cuts, a camera that moves through each diagram, and seams carried by a move. Every adjective
below is a number; `kit/motion.py`, `blocks/stage.html`, `blocks/lens.html` and `kit.css` hold them.

## Stage (the ground, one continuous layer under every scene)

Owner feedback on the fourth pilot dropped the night ride (D109): "fall back to some minimal
abstract background, with subtle movement without distracting the content". `blocks/stage.html`,
adapted from registry `mk-background` and `mesh-gradient-bg`.

- Ground: palette surface `#12141b`, flat.
- Two light fields, radial gradients fading to nothing at 72% of their radius (no edges):
  slot 1 `#4a8fd6` at 10% peak, 1700 px across, centred at (384, 238) (upper left); slot 2
  `#d9773a` at 6% peak, 1800 px across, centred at (1574, 864) (lower right). Peaks 1345 px apart,
  so the fields never stack.
- Drift: each field on two sines, ±40 x ±28 px (periods 37 s / 31 s) and ±40 x ±30 px
  (43 s / 47 s); top speed about 7 px/s. No reaction to seams; continuous at root level.
- Bokeh (owner, sixth pilot: "some subtle blur effect that move very slowly"): six out-of-focus
  discs above the fields, radial gradients with a flat core to 30% of the radius and a falloff to
  nothing at the edge (never sharp, no CSS blur). Sizes 220-560 px; peaks ink-1 at 2.5-3.5%,
  slot 1 at 3.5-5%, slot 2 at 4%. Each drifts on two sines, ±30-50 px over 59-97 s periods, top
  speed about 5 px/s. Behind every scene (stage z-index 0).
- Contrast on the brightest ground (field 1 peak, about `#18202e`): ink 14.2 / 7.9 / 4.6 :1,
  slot 1 4.8 :1, slot 2 5.2 :1. Worst case with a 3.5% ink-1 disc over that peak: ink 2 7.2 :1,
  ink 3 4.2 :1 (strokes only, never text), slot 1 4.4 :1, slot 2 4.7 :1; `hyperframes check`
  contrast passes.
- Canvas: full size again (no 0.9 scale); content box 120 / 96 px from the
  edges, camera reframes clamped to the 5% action-safe margin (`assets/motion.js`).
- Near (registry `grain-overlay`, `blocks/lens.html`, above the scenes): static fractal grain at 5%
  and a vignette from 55% radius to 50% black at the corners. Static because re-seeded grain
  costs most of the 6 MB budget under H.264.
- Panels: `rgba(28, 31, 41, 0.84)` with a 2 px `#2a2e3a` hairline and a contact shadow
  `0 30px 60px rgba(0, 0, 0, 0.45)`. No backdrop blur.

## Seams (3 kinds, each a camera move; the stage never cuts)

Seam kinds rotate push, whip, push, whip ..., and the seam into the closing scene is a dip.

| Seam | Out (end of scene N)                                                 | In (start of scene N+1)                        | Stage |
| ---- | -------------------------------------------------------------------- | ---------------------------------------------- | ----- |
| push | shot scale 1 → 1.32, blur 0 → 14 px, opacity → 0, 0.45 s `power3.in` | scale 0.86 → 1, blur 12 → 0, 0.75 s `expo.out` | none  |
| whip | shot x 0 → -280 px, blur 0 → 16 px, opacity → 0, 0.32 s `power3.in`  | x +280 → 0, blur 16 → 0, 0.6 s `expo.out`      | none  |
| dip  | frame darkens 40% for 0.1 s (3 frames), hard cut                     | blur swap: blur 10 → 0, 0.5 s `expo.out`       | none  |

The cut sits at the fastest frame: every exit accelerates into the seam and every entrance leaves it
at full speed. The film's last 0.6 s fades the shot to the stage.

## Show, don't write

Owner feedback on the second pilot: "i still see this presentation slide like sentence? can make
everything more visual whenever it makes senses?" So no scene is text-first. Every beat is a
picture of icon nodes (hand-drawn line icons, `assets/icons/`) joined by wires; on-screen text is
only labels of at most 4 words (the content schema rejects longer), each on the part it names.
No headings: the voice says what the scene is about and the picture shows it.

| Kind     | Picture                                                                                                                                                                                    |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `title`  | kinetic title, then the subtitle as slabs that drop and stack, the foundation widest                                                                                                       |
| `hub`    | the subject in the middle; what it knows wires in with a pulse, what it does pulses out                                                                                                    |
| `layers` | a camera dive: one layer per frame, top to bottom, its large nodes on its line; then the floors close up and the camera pulls back to the stack; the feeding line brightens and motes rise |
| `flow`   | steps on one track, a token carrying the work; me underneath, wired to the steps I touch                                                                                                   |
| `fork`   | one thing comes in and goes one of 2-4 ways: source on the left, an optional gate, branches fanning right as named; a condition pill on each wire, a deny or failure branch in slot 2      |
| `loop`   | a ring a token keeps circling (runs alone); events leave it, the ones for me travel to me                                                                                                  |
| `tally`  | two groups compared by count: one dot per unit, counters, a caller wired to what it uses                                                                                                   |
| `close`  | the pair the film is about, joined by a wire the work runs along, then a row of what's next                                                                                                |

### Storyboard, 01-how-i-work (what the viewer sees while the voice speaks)

1. Title "How I work" builds; a dashboard slab drops onto a wider company-foundation slab.
2. Friday's robot tile in the middle; me, my team, my work, habits and rules wire in with pulses as
   named; routine work pulses out from Friday.
3. Camera dive (owner's pick on the sixth pilot): "Me / I steer" fills the frame, then the camera
   travels down a floor at a time: the dashboard, sessions, terminal and work folder; plans,
   graphs and journals in git; the company foundation. The floors close up as the camera pulls
   back to all four stacked; on "feeds every session" the company line brightens and orange motes
   rise up through the stack. No cards, no arrows (D108).
4. Me under an empty track hands in the request; a token runs Request, Plan, Build, Review,
   Merge; the arc closes the loop; wires drop to me at the interview, the draft and the yes.
5. A ring with a token circling ("Runs alone"): Plan, Build, Check; Check flashes orange and a
   retry badge spins by it; then a question, the draft MR and the merge travel across to me.
6. Personal versus company: blue dots for the owner's layer against orange for the company's, counters
   for hooks and rules; Friday appears between them and wires out to the company skills it calls.
7. Me ("I decide") and Friday (routine work) joined by a wire with pulses; the four parts of the
   post arrive below as they are named.

## Type motion

- Title (up to 4 words): registry `kinetic-center-build`; each word enters from +60 px with 3.5 px
  blur, the phrase re-centres, 0.33 s first word, 0.43 s each push. 200 px Bricolage 800, -0.03 em.
  Longer titles: per-word blur-in, 128 px.
- Nodes: the tile pops (scale 0.6 → 1, blur 8 → 0, 0.6 s `expo.out`), its icon strokes draw on
  (`stroke-dashoffset` 1 → 0, 0.7 s `power2.inOut`, 0.08 s apart), the label blurs in 0.35 s later.
  A node that is the scene's anchor (the subject, me) rides the seam in and only draws its icon.
- Wires draw on like icon strokes; pulses (18 px dots) run along them in 0.6-0.8 s `power1.inOut`.
  A step that is working lights its border in slot 1; a failure lights it in slot 2.
- Strata lines draw on like wires, their labels blur in 0.2 s later; title slabs drop 70 px, 0.7 s `expo.out`.
- Counters count up over 0.9 s `power2.out` as they are spoken; dot fields fill over 0.9 s.
- Landed labels are dead still; the motion moves to tokens, pulses, the camera and the stage.

## Camera (inside each scene, on the `.cam` wrapper)

- Diagrams grow one part per spoken anchor; the camera reframes onto the part just named:
  scale 1.04-1.06, moving it 30-45% of the way to frame centre, 1.1 s `power2.inOut`, the shift
  clamped so the scene's content box stays inside the 5% action-safe margin (never crops a heading).
- Parts already named dim to 38% in 0.45 s; the part being spoken is at 100%.
- The layers dive (`kit/dive.py`, `kit/scenes/layers.py`) moves instead of reframing: floors
  800 px apart, one move per floor of 0.9 s `power2.inOut` with a 5 px blur peak mid-move,
  arriving 0.25 s after the floor's first word (later if the floor above still needs its hold);
  each floor held at least 1.5 s. The pull-back
  (1.1 s `power2.inOut`) closes the floors to 510 px apart and scales to 0.48 so the stack fills
  960 px; part names fade there (they would fall under the type floor), layer names stay.
- About 1.4 s after the last part (and at least 2.1 s before the scene ends) the camera pulls back
  to scale 1 and every part returns to 100% in 1.0 s: the whole diagram is the scene's last frame.

## Pacing

- Reveals land on the narration word that names them (`kit/anchors.py`, character share of the
  scene's voice span, 0.1 s lead), at least 0.6 s apart, none after 85% of the voice.
- The stage drifts on every frame, slowly enough to go unnoticed; foreground events every 2-4 s.
- The closing picture holds at least 2 s before the final fade.

## Sound

Voice normalised to -16 LUFS integrated (true peak -1 dBTP). Music bed `public/music/warm-cup-of-coffee.mp3`
at -45 LUFS integrated (about 29 dB under the voice), looped to length, 1.5 s fade in and out (D104).

## Banned

A sentence on screen; a heading alone; bullet dots; icons in circles; mono caps labels; every element fading and sliding up; a creeping scale on a landed
title; text moving while it is read; glow, neon, glass cards; a hard cut between two worlds; the
same entrance on every scene.
