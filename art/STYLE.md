# Art style

Loops 18 to 20 follow this page. The reference is `art/scenes/cafe-corner.py`: build new areas from the same parts.

The look: a hand-made toy village filmed up close. Chunky shapes, real materials, warm sun, one clear focal point.

## Palette

Use the names in `art/kit/palette.py`. Do not add a colour before trying `vary()` on an existing one.

| Role                           | Colours                                            |
| ------------------------------ | -------------------------------------------------- |
| Walls, sign, trim              | cream `#FFE9C8`, warm white `#FFF5E6`              |
| Accent, at most three per view | coral `#EE6A55`, teal `#3FBFB2`, mustard `#F0B64A` |
| Shadow side, ink               | plum `#6A4A8A`, ink `#33294A`                      |
| Ground                         | lawn `#7FB04A`, sand from the `ground` material    |
| Lamp light                     | `#FFC46B`; lamps use linear (1.0, 0.62, 0.3)       |

The biggest coral object in a view is the focal point. In the cafe corner that is the roof, then the scooter.

## Materials

All live in `art/kit/materials.py`. Colour comes from the mesh, so one material serves many objects.

| Material                  | For                            | What makes it read                            |
| ------------------------- | ------------------------------ | --------------------------------------------- |
| `plaster`                 | walls                          | rough, trowel lumps, darker near the ground   |
| `wood`                    | beams, crates, tables          | grain along the longest side, pale worn edges |
| `stone`                   | plinth, kerb, chimney          | rough, uneven size and tone                   |
| `tile`, `ceramic`         | roof, mug, cups                | thin glaze over uneven colour                 |
| `paint`                   | scooter, helmet                | clear coat, sharp highlights                  |
| `metal`, `satin`, `gloss` | fittings, props, eyes          | roughness only                                |
| `fabric`, `fur`, `skin`   | awning, clothes, cats, people  | sheen or a little light passing through       |
| `leaf`                    | every plant                    | normals come from the crown, not the card     |
| `glow-*`                  | lamps, bulbs, rooms, headlight | strength set per look                         |

Two neighbouring surfaces should differ in roughness, not only in colour.

## Edges and scale

- 1 unit is 1 metre. Doors are 2.0 tall, table tops 0.74, a standing person about 1.5 with a large head.
- Every hard edge has a bevel: 0.01 on slats, 0.02 to 0.03 on beams, 0.05 on stones. No razor edges.
- Nothing is straight or evenly spaced. Use `wobble`, `jitter` and `vary` with a fixed seed.
- Characters are melted from lumps with `sculpt`: round, big-headed, small features low on the face.

## Detail density

- Big, medium, small in every group: house, barrel, cup.
- Detail goes near doors, tables and faces. Road, far lawn and sky stay calm.
- Leave lower centre calm: about 600 to 1320 across and 820 to 1010 down on a 1920x1080 page. The chat covers it.
- Budget: under 400k triangles per area with copies counted. Repeat with `copy_of`, never by rebuilding.
- Plants: leaf cards over a hidden hull. No smooth blobs, no cone grass. Flowers grow in drifts of one main colour.
- Grass clumps are wide and flat: a few tall blades, many short ones of a single triangle, so neighbours overlap. Compact
  tufts read as separate plugs on a carpet. The four greens drift over the lawn in patches of a few metres.
- The ground under the grass is darker than the blades and streaked, so gaps read as depth. A lawn as bright as its grass
  looks like felt.
- Thin the grass where buildings hide it and spend it in the foreground. Under tables it grows at half height.
- Lived-in spots count more than surface detail: a cake and a jar behind the glass did more for the cafe than its plaster.
- Curved outlines seen against a light rim need 16 steps or more (`curve_through`); 8 read as facets.
- Grass casts no shadow; with shadows the lawn turns black.

## Camera and light

- For stills: 41.5 mm lens, camera about 18 m away and 5 m up, looking slightly down. f/2.0, focus on the main group.
- In the browser the camera goes all the way round, 110 m away and 30 degrees up at rest, down to 12 m and 20 degrees. There is no
  back side: judge a thing from eight sides, far and near (`art/check-export.py --round 8`).
- Day: low warm sun from the left, blue sky fill, AgX High Contrast, exposure 0.15.
- Night: weak blue moon, warm lamps with real light behind every glowing part, AgX Medium High Contrast, exposure 0.9.
- Dawn: soft gold sun from the right, 60 degrees off the view and 18 up, lavender fill, AgX High Contrast, exposure 0.25. Rooms are lit,
  everything outdoors is off.
- Dusk: orange sun from the left, 62 degrees off the view and 16 up, violet to peach sky, AgX High Contrast, exposure 0.35. Lamps give 0.35
  of their night light: the sun still draws the shadows and the lamps already glow.
- All four are records in `LOOKS` of `art/scenes/cafe-corner.py`.
- A low sun nearer to 85 degrees leaves the south fronts to the fill, and the cafe looks overcast. Near 60 it still grazes them. At dawn
  the great tree shades the cafe if the sun is lower than about 15 degrees.
- A low sun needs a weak fill (0.65 to 0.7) to show its colour. With 1.0 dawn was grey. The walls that face away from it
  get `counter` instead: a very wide, cool light of 1.0 from the other side, too soft to throw a shadow one would notice.
- AgX pales the sky too. For pale gold on screen the sky needs a clear amber, about (1.05, 0.64, 0.28). Between gold and blue goes a
  pink or lavender stop, or the middle turns grey.
- The wide view sees only sky below the horizon, down to a sine of -0.64. The look's mood has to be in those stops.
- Every sign has its own lamps, or its name is lost at night.
- Check each area in all four looks before calling it done.

## In the browser

- Judge edges at 100 % on a plain 1x screen. The best tier draws at 1.5 times the size and averages tone-held colours; without
  that, white trim against dark wood shows steps that the stills do not have.
- Clouds: soft pictures from `art/sky/clouds.py`, coloured per look in `src/scene/sky/sky-looks.ts`. Keep them clear of the
  rock: where a picture cuts into it, a hard line shows.
- Lens blur stays under 2 pixels at 1080 lines. It is there to part the cafe from the distance, not to be noticed.
- Lamps get a small bright halo and a wide faint one. No full-screen bloom: it washes out the sign.
- A mover sees lamps without their housings. If it looks too warm at night, lower that lamp's share in `SHADED` or make `PALE_LAMP` paler
  (`art/export.py`), not the lamp in the scene.
- Small white things fade into the day sky: flying ones need a mid-tone underside and dark wing tips.
- Characters are lit live, so at night their colours lean pink. Check cream and white coats in the night look, and skin and an
  orange cat next to them: what cools a coat must not grey a face.
- By dawn and dusk a white coat takes the sun's gold or orange on one side and lavender on the other. That is right; only at night
  are whites cooled.
- Text over grass or sand needs a backing; a text shadow is not enough by day.

## Lessons from the whole island

For whoever adds to the island or bakes it again:

- Judge the wide shot first. One focal point (the great tree), three middle ones (the shops, the cafe, the highland), calm
  lawn between. A small thing that nobody can see there goes on open lawn, not behind a roof.
- After moving a place, check what sits on it. Things take the ground's height at the middle of their place; at the edge of a
  terrace the ground may lie a metre lower.
- A street lamp has 420 W. Within 5 m of a door it burns the wood out to pink; `DOOR_AWAY` in `art/land/layout.py` keeps it off.
- AgX turns strong saturated light pale. A red lamp or a lit room stays red or amber by night only when it is painted much darker
  than it should look: about 1.8 in the strongest channel after the glow's strength.
- Boughs count when something drives past: the road needs 1.7 m to the outer side of its centre line, up to 2.4 m high.
- The bed of the pond looks like dry sand where it is shallow. The water of loop 20 has to reach 3.9 m from the pond's middle.
- Below the horizon the day sky is nearly white. Pale edges of hanging plants vanish in it until loop 20 colours it.
- Judge smoke against what stands behind it. White smoke in front of a white cloud is gone; the cafe's cloud stands close behind the
  roof so that the wide view has blue sky there. A cloud moved along the line from one camera keeps its picture in that view.
- Bright round spots on water read as flecks. Glints take the colour of the reflected sky and stay below white.
- Copies of one soft picture need a turn of their own, or their flat undersides line up to a ledge.
- A few centimetres of sway do not show in the wide view. What shows a gust there is the grass turning lighter (`sheen` in `src/scene/wind.ts`).
- Clouds nearer than the waterfalls are drawn after them, sorted anew as the camera goes round. Check that order from all eight sides.
- The highland fall is seen in the wide view and behind the pond. Keep the ground right of the two pines free of tall trees.
- A moved building leaves its old shadow in the `land` and `corner` textures. Bake both again after any move.
