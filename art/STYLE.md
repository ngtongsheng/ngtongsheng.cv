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
- Grass casts no shadow; with shadows the lawn turns black.

## Camera and light

- 41.5 mm lens, camera about 18 m away and 5 m up, looking slightly down. f/2.0, focus on the main group.
- Day: low warm sun from the left, blue sky fill, AgX High Contrast, exposure 0.15.
- Night: weak blue moon, warm lamps with real light behind every glowing part, AgX Medium High Contrast, exposure 0.9.
- Every sign has its own lamps, or its name is lost at night.
- Check each area in both looks before calling it done.
