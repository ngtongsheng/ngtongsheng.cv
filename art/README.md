# Art

Blender sources for the island scene. Every asset is made or processed by a committed Python script, so any scene
can be regenerated; nothing is edited by hand in the Blender window.

## Setup

Blender 5.3.1, portable zip, no installer:

1. Download `blender-5.3.1-windows-x64.zip` and `blender-5.3.1.sha256` from
   <https://download.blender.org/release/Blender5.3/>.
2. Check the zip against the `.sha256` file.
3. Unzip into `~/tools/blender/`. The `BLENDER` environment variable overrides the executable path.

## Run

```sh
node art/run-blender.mjs art/smoke.py
```

The smoke script renders a cube with Cycles on OptiX to `art/out/smoke.png`.

Check `nvidia-smi` before a render or bake. The local AI server is off by the owner's decision and stays off: do not
start it, also not after a GPU job. Never stop another session's training or bake; wait for it. One bake at a time.

## Characters

```sh
node art/run-blender.mjs art/scenes/characters.py --look night     # line-up still, next to the corner's baked villager
node art/run-blender.mjs art/scenes/characters.py --look day --view animals   # also cats, sheep
node art/run-blender.mjs art/scenes/characters.py --look day --view flyers    # also ducks, drone, butterflies
node art/run-blender.mjs art/characters/export-characters.py       # rewrites public/scene/characters/, no bake, no GPU
```

People, animals and the drone outside the corner are lit live and carry no texture. `export-characters.py` writes one packed model per
group and `characters.json` with files and sizes. It prints kB per group and exits 1 when a group passes its share
(`SHARES`) or the sum passes 600 kB (people 200, animals 170, air-and-water 130; 455 kB in all); `--share people=1` tries another share. A new group is a function in `GROUPS`.

- **Parts.** Each node is one part, drawn as copies. Material names say how: `cloth` and `glaze` are light grey and take a
  colour per copy, `plain` and `gloss` keep their vertex colours. Creases are darkened into the vertex colours.
- **Coat.** A cat's fur (material `coat`) stores (stripe, open, pale) in place of a colour; `src/scene/characters/coat.ts`
  mixes it with the copy's coat. A butterfly's wing (`wing`, one sheet seen from both sides) stores (edge, open, pale) the
  same way. The browser makes `glow` (the drone's light) shine.
- **Flights and the pond.** `birds` and `drone` in the cast have a closed `path` and the heights to `clear`; butterflies
  have `haunts`; ducks and fish are placed from the middle of the layout's pond, which `pond.at` overrides.
- **Same file every run.** Blender returns faces in another order each time and `noise_vector` another noise, so
  `export-characters.py` sorts points and faces, and characters use no `wobble`.
- **Places.** Empty nodes such as `seated-head` or `standing-right-hand` are frames on a body. Heads, hair and hats have
  their origin at the neck, where the head turns.
- **Cast.** `src/scene/characters/cast.json` says who sits where: seat name, pose, colours, extras. A seat that
  `public/scene/land/layout.json` does not have is skipped. There, `at` is the floor between the feet or the top of a seat
  0.46 high, in browser axes, and a `turn` of 0 faces +Z. A cat on a slope (the cafe roof) also has `slope`, and may have
  `turn` and `look`; the two walks are the only coordinates in the cast.
- **Shelter.** Live light passes through roofs. `shelter` in the cast says from which height a roof shades someone, how much
  sky they see and how much window light reaches them.
- **Night.** `moonlight.ts` takes some red and a little blue out of every character, or white coats read pink.
- **Sheep.** Each shuffles round a circle through its seat. `turn` lays the circle away from neighbours, the road and
  dips in the ground; `sheep.test.ts` keeps it half a metre from every other seat.
- **Road and lamps.** The rider follows `road.line` of the layout. By night the lamps in its `lamps` list stand in the
  pool of live lights with the corner's own. A set's baked `ground` and `solid` show the rider's shadow once
  `movers.shade` has the set.

### Seats

| Where                  | Seats in the layout                                                                         |
| ---------------------- | ------------------------------------------------------------------------------------------- |
| Cafe                   | `cafe-keeper` (barista), `cafe-roof-cat`; the villager and teal-table cat are in the corner |
| Record shop, bookshop  | `speaker-cat`, `book-stack-cat`, `bench-reader`, `vending-cat`                              |
| Meadow                 | `hammock-cat`, `hammock-friend`, `picnic-cat`, `nook-cat`                                   |
| Forest camp            | `camper`, `camp-cat`                                                                        |
| Highland, great tree   | `observatory-cat`, `swing-cat`                                                              |
| Pond, garden, roadside | `fishing-cat`, `painter`, `gardener`, `scarecrow-cat`                                       |
| Open ground            | `sheep-1` to `sheep-6`                                                                      |

## Bake and export

```sh
pnpm scene:bake                                 # about 7 minutes; rewrites public/scene/corner/ from scratch
node art/run-blender.mjs art/bake.py --size 1024 --samples 16      # quick look, about 2 minutes
node art/run-blender.mjs art/export.py                             # files only, from the last bake
node art/run-blender.mjs art/check-export.py                       # draws the exported files, to compare with the stills
```

`bake.py` writes about 500 MB to `art/out/cafe-corner/bake/`; delete it when the export is final. `export.py` prints the
size per look and fails above 3 MB. `check-export.py` writes `art/out/cafe-corner/export-<look>.png`.

Still things carry surface colour and light in one texture per look, not a shared colour texture plus a light map. A
visitor loads one look only, so one texture is half the download at the same sharpness, and it keeps the glow through
cloth and skin and the soft reflections. Highlights are baked for the still camera, so they do not follow the camera.

Faces that no allowed camera can see are left out. Allowed: up to 52 degrees either side of the front, 4 to 32 degrees up
(`ARC` and `RISES` in `bake.py`), and the `VIEWS` of the scene. Widen them there before adding a viewpoint.

## Exported files

`day.json` and `night.json` list the files of one look with their sizes. Every other name carries a hash of its content,
so it can be cached forever; the two manifests cannot.

| Role           | Holds                                                                                         |
| -------------- | --------------------------------------------------------------------------------------------- |
| `model`        | All geometry, shared by the looks: a GLB, gzipped. Unpack with `DecompressionStream("gzip")`  |
| `solid`        | Baked colour of buildings, props and people, for node `solid`                                 |
| `ground`       | Baked colour of node `ground`                                                                 |
| `tints`        | Bytes: baked colour per point or per plant, see below                                         |
| `movers`       | Plain colour of the rider and the cats, with creases darkened. Ordinary sRGB, shared by looks |
| `surroundings` | Round view from the rider's place, for reflections on movers and glass                        |
| `tone`         | Strip of 32 tiles that turns linear light into the stills' screen colour, exposure included   |

**Light encoding.** `solid`, `ground`, `surroundings` and the colours in `tints` store `s = light / (light + range)` per
channel, with the sRGB curve on top. Decode: `light = range * s / (1 - s)`, where `s` is the linear value, which an
sRGB texture gives by itself. Cap `s` at 254.5/255. `range` is in the manifest: 1.0 by day, 0.5 by night. Light is scene
linear with Rec. 709 primaries. Nothing clips: the lamp-lit right wall of the cafe keeps its detail at night.

**Tone.** Input per channel: `(log2(light) - log2Min) / (log2Max - log2Min)`, clamped. Red runs across a tile, green
down, blue picks the tile. The values are screen colours; do not apply the sRGB curve again. Everything drawn goes through
it, movers too, instead of a three.js tone mapping.

**Nodes.** Y is up. Texture rows start at the top, so load `solid`, `ground` and `movers` with `flipY = false` and
`surroundings` with the default. There is one texture layout per node (`uv`), so no second `channel` is needed.

- `solid`, `ground`: unlit, decoded texture.
- `cores` (dark insides of crowns), `clouds`: unlit, one tint per vertex. The browser draws the clouds into a picture of
  their own and frays their edges, so they need shape and light but no fine detail.
- `leaves`, `grass-*`, `flowers-*`: instanced, unlit: vertex colour x tint of the plant x its brightness step. Steps are
  `slots` bytes per plant at `slotOffset`, scaled by `slotTop` / 255; the vertex attribute `_slot` says which one to use.
- `glow-lamp`, `glow-string`, `glow-room` and material `glow-headlight`: unlit colour x `glows` in the manifest. They cast no
  shadow: the lamps hang inside them.
- `glass`: transparent, reflects `surroundings`.
- `rider` with `rider-scooter`, `rider-body`, `rider-head`, `rider-scarf`, `rider-cat`, `rider-flowers` and three
  `rider-wheel-*`, and `cafe-cat`: lit live by `lights` and `surroundings`. They leave no baked shadow.
- `cafe-sign`: empty node in the middle of the board. X runs along the text, +Y faces the reader and -Z is up; `extras` has
  the free width and height in metres.

**Manifest.** `lights` are in three.js units (lux for directional, candela for point). `shadow` names the light that throws
the movers' shadow and the colour to multiply the ground with inside it. `sky.stops` are rows of sine of elevation, red,
green, blue in linear light, before tone.

## Layout

| Path                                                           | Holds                               | In git |
| -------------------------------------------------------------- | ----------------------------------- | ------ |
| `art/*.py`                                                     | Scripts that bake and export        | yes    |
| `art/kit/`                                                     | Shapes, materials, camera and light | yes    |
| `art/scenes/`                                                  | One script per scene still          | yes    |
| `art/buildings/`, `art/props/`, `art/land/`, `art/characters/` | Models                              | yes    |
| `art/downloads/`                                               | CC0 models under 5 MB each          | yes    |
| `art/out/`                                                     | Renders and `.blend` files          | no     |
| `public/scene/`                                                | Exported web files                  | yes    |

A CC0 model of 5 MB or more is not committed: keep it in `art/out/` and record its URL and checksum in `SOURCES.md`.
No folder is named `build` or `dist`; agents cannot read those.

## Naming and units

- Files and folders: kebab-case. Blender objects and materials: kebab-case, by what they are (`cafe-awning`).
- 1 Blender unit is 1 metre.
- Blender is Z up. Exports are Y up, as three.js expects.
