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

## Sky

`public/scene/sky/` has one set of files for all looks. The shares are kB (`SHARES` in `export-sky.py`); `art/budget.json` holds
the 300 kB for the folder.

| Role in `sky.json` | Holds                                                 | Drawn by                        |
| ------------------ | ----------------------------------------------------- | ------------------------------- |
| `clouds`           | Six cloud shapes; also the smoke's puffs and the mist | `sky/clouds.ts`, `sky/smoke.ts` |
| `water`            | Surface of the pond and both channels                 | `water/pond.ts`                 |
| `ripples`          | Tiling slopes and height                              | `water/water-shader.ts`         |
| `falls`            | Sheets of both waterfalls                             | `water/falls.ts`                |

Clouds have a share of 120 kB, `water` and `ripples` 60 kB together, `falls` 40 kB. Stars, wind, pollen and fireflies are shader code and
download nothing.

**A look** is one record in `src/scene/sky/sky-looks.ts`: sky stops, the glow toward a low sun, stars, and the colours of clouds,
smoke, water and falls. The type names each value that is missing. Its rig is a row of `LOOKS` in `art/scenes/cafe-corner.py`, the
one list of looks for the bake; the record's stops follow the seen ones there and may reach lower. It also needs a `RANGE` and a
`GROUND_QUALITY` in `art/export.py`, its name in `scripts/scene-size.mjs` and in `lookSchema` of `src/scene/load-scene.ts`, a row in
`src/scene/characters/look-habits.ts` (lamps lit, moonlight, butterflies asleep) and its baked files. Where the light comes from is
not in the record: it is the direction of the light `sun` in the corner's manifest. `clouds.haze` gives the haze on clouds its own
stops where the sky's would spoil them: by day the pale sky near the horizon turned the clouds of the wide view grey.

`node art/run-blender.mjs art/sky/export-sky.py` renders the clouds of `art/sky/clouds.py` on the GPU in about a minute and
writes `public/scene/sky/`: `sky.json` and one file per kind, shared by all looks. Shares and `--share` work as for the
characters. The picture `clouds` has a row per shape with three grey tiles: light from the left, light from the right (both as
square roots) and cover. Two runs differ in the last bits, so the file gets a new name each time; `--only water` leaves it alone
and needs no GPU.

`art/sky/water.py` cuts the surface of the pond and both channels from `height()` and from the posts and the hull at the
water line, so run it again when one of them moves. The mesh `water` stores depth and flow in place of a colour and the
closeness of wood in its `uv`; `ripples` is a tiling picture of slopes and height. `src/scene/water/water-shader.ts` draws
them. The surface ends in a straight edge at each fall's `lip`, as wide as the channel.

`art/sky/falls.py` makes both waterfalls from those edges on: three bowed sheets each, held clear of the rock of
`art/land/cliffs.py`. Run it again (`--only falls`) when the rock or a channel changes. `src/scene/water/falls.ts` draws the
sheets, the spray and the mist; the middle sheet starts with the flat water's own colour, so both change together.

## Characters

```sh
node art/run-blender.mjs art/scenes/characters.py --look night     # line-up still, next to the corner's baked villager
node art/run-blender.mjs art/scenes/characters.py --look day --view animals   # also cats, sheep
node art/run-blender.mjs art/scenes/characters.py --look day --view flyers    # also ducks, drone, butterflies
node art/run-blender.mjs art/characters/export-characters.py       # rewrites public/scene/characters/, no bake, no GPU
```

People, animals and the drone outside the corner are lit live and carry no texture. `export-characters.py` writes one packed model per
group and `characters.json` with files and sizes. It prints kB per group and exits 1 when a group passes its share
(`SHARES`) or the sum passes 600 kB (people 200, animals 170, air-and-water 130; 306 kB in all); `--share people=1` tries another share. A new group is a function in `GROUPS`.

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
  sky they see and how much window light (`glow`) reaches them. The live lamps only follow the rider and the camera, so someone
  sitting under a street lamp or by a fire needs a little `glow` too (0.04 to 0.08), or they are a dark shape by night.
- **Night.** White coats read pink between warm lamps and a blue sky. So `surroundings.ts` takes a third of the colour out of the
  light from all round, `moonlight.ts` takes some red out of the white and cream things that move, the rider's included, and
  `PALE_LAMP` in `art/export.py` makes the live lamps paler than the baked ones. Skin and orange fur keep their colour: cooled
  like the whites they turned grey.
- **Sheep.** Each shuffles round a circle through its seat. `turn` lays the circle away from neighbours, the road and
  dips in the ground; `sheep.test.ts` keeps it half a metre from every other seat.
- **Road and lamps.** The rider follows `road.line` of the layout. While the lamps burn, those in its `lamps` list stand in the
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
pnpm scene:bake --all                           # every set in all four looks; the same command goes on after a stop
pnpm scene:bake --set land                      # bakes and exports one set; without --set it is the corner
pnpm scene:bake --set land,shops --looks dusk --samples 16   # light for a preview, files at their final size
pnpm scene:size                                 # kB per set and look; fails when art/budget.json is exceeded
node art/run-blender.mjs art/bake.py plan --set all                # what is still to bake, and why
node art/run-blender.mjs art/export.py --set land                  # files only, from the last bake
node art/run-blender.mjs art/check-export.py --set land --view wide   # draws the exported files, to compare with the stills
node art/run-blender.mjs art/check-export.py --set land --eye 10,-34,2 --target 11,-27,0.6   # the same from up close
```

`scene:bake` stages each set once (models, sorts, unwraps, saves `stage.blend`) and then bakes its looks from that file, one
Blender run per look. Before each run it waits, in steps of five minutes, until 12 GB of memory are free and nobody else works on
the graphics card. It prints a line `Done:` with seconds and peak memory per run. When a set fails it goes on with the others
and exits 1 at the end. Everything lands in `art/out/<set>/bake/` (`art/out/cafe-corner/bake/` for the corner); delete it when
the export is final.

`export.py` replaces all files of the set by those of the looks it is asked for, prints the size per look and fails when the set
is over its share. `check-export.py` writes `export-<look>-<view>.png` next to the bake.

### Resuming

Blender returns faces in another order each time it models, so two stagings of a set have different texture layouts and a look
only fits the staging it was baked in. `art/kit/stamps.py` keeps them together:

- `stage.json` holds the settings (samples, sizes), a digest of `shared.npz` and one of every script in `art/` that took part.
  When one of these differs, the set is staged again and all its looks are baked again.
- Each `<look>.npz` holds a digest of `stage.json` and of its own row of `LOOKS`. When only the row changed, only that look is
  baked again, in the stage that is there.
- Comments, docstrings and the tables `LOOKS` and `SIZES` do not count as a change of the script. The row or size does.
- Files get their name when they are whole, so a killed run costs one look at most. `export.py` refuses looks that do not fit.

### Sets

The island is exported in sets, because one texture cannot hold it. `corner` is the cafe corner, a scene of its own
(`art/scenes/cafe-corner.py`). The others are parts of `art/scenes/island.py`: what a script links into the collection
`set_group("land")` (`art/kit/sets.py`) is the set `land`. Everything else on the island still shades and lights the set, but
is not exported with it. To add a set, give it a share in `art/budget.json` and its name in `SET_NAMES` of
`src/scene/load-scene.ts`. A set's texture is 2048 wide; one that does not fit its share gets a smaller one in
`SIZES` of `art/kit/sets.py`.

The corner is modelled alone, as it was approved, and baked with the rest of the island standing around it, so its edge is
shaded by the same trees and buildings as the ground next to it. The lamps along the road light only the last metres of the
corner's ground and grass (`near_seam` in `art/bake.py`): the approved picture by night has no other lamps. Tone, lamps for the movers and `surroundings` come from the corner; the
other sets bring only a model, `solid`, `ground` and `tints`, and each of these only when it has something to show.

`art/budget.json` holds the most a visitor may download, in kB (1000 bytes) per look. `sets` has a share per set, with everything a
computer loads of it. `computer` and `phone` hold all sets together: `first` is the first download, `whole` counts the sharp
pictures too. The heaviest look counts.

Heaviest look of the trial bakes at 64 samples, from `pnpm scene:size`: a computer takes 4906 kB at first and 7900 with the sharp
pictures, a phone 3880 and 5252. A visitor loads one look. Models, characters and sky are the same files in all four, about
3060 kB together.

### Ground

One height function (`art/land/layout.py`) and one soil colour (`turf` in `art/land/corner.py`) serve both pieces of ground, the
corner's and the island's. They meet on the line `corner.seam(x, y) == 1`. Around it each dips 15 cm under the other, with
the shading of the level ground, so there is neither a gap nor a crease. At the edge of the island both curl under in the same
way (`under_rim`), and the rock of `art/land/cliffs.py` starts with as many points round the island as the turf has, so that no gap
opens between them. The ground is level below the greenhouse (`before_rim` in the layout), or the lawn would grow through its floor.

Ground under a building would be baked black. It gets at least a quarter of the light it has without the building, so a
building that ends up smaller than the one in the bake shows shade around it and no black hole.

The bake has no water in it: the pond's bed is lit as if it lay open. Only the stills show a stand-in for the water.

### Repeats

Solid things of a new set that share one mesh, as `copy_of` makes them, are exported once and placed as instances. They have
no texture. Each copy has one colour and nine brightness steps: its top, and four sides, each low and high. The steps are
the baked light, averaged by how bright it looks over the open faces. The mesh itself carries the colour of the material with darkened
creases. So a copy costs about 45 bytes, but a shadow edge across it is lost. A thing that is seen from up close and stands
there once should not be a copy. `bake.py --melt` gives every copy its own texture instead, to compare. Lamp glass and panes
of copies are melted into the `glow-*` and `glass` nodes.

### Moving scenery

`keep_turning(item, "spin", axis=(0, 0, 1), speed=0.7, excited=3)` (`art/kit/turning.py`) marks an object of a set. It lands in
the collection `turning` and becomes a node of its own that turns around the object's origin. `src/scene/turning-parts.ts`
plays it from the node's `extras`, in browser axes: `{"motion": "spin", "axis": [0, 1, 0], "speed": 0.7, "excited": 3}`.

- What spins is lit without the shade of the still things of its set, which would otherwise travel round with it.
- `spin` goes round, `sway` swings `reach` radians to each side, `blink` dims the glowing faces and moves nothing.
- `speed` is in radians per second. While an answer streams it is `excited` times that. Reduced motion slows it to a fifth.
- Its light is baked where it rests and turns along with it. That is right for flat, matt things that turn in their own
  plane, such as a record or sails. Highlights would go round with it, and a dome that spins would carry its sunny side
  around: keep the first matt and let the second sway a little.
- It leaves no baked shadow, and all its faces are exported.

Still things carry surface colour and light in one texture per look, not a shared colour texture plus a light map. A
visitor loads one look only, so one texture is half the download at the same sharpness, and it keeps the glow through
cloth and skin and the soft reflections. Highlights are baked as seen from straight above each face, so they favour no side and do not follow the camera.

The visitor can look from anywhere, so the export knows no cameras. A face goes into the files when it is open: some ray from it
travels 1.5 m without touching anything (`art/kit/sight.py`). Faces inside walls, below the ground and between things that touch
stay out, and so do the backs of closed shapes; an open sheet is tried from both sides. Plants hide nothing. The ground is always
whole. Leaves face away from the middle of their crown.

How sharp a face is goes by its place (`shares` in the same file): fronts, signs and what stands beside the road 1, others 0.6,
undersides, backs of roofs and rock below 5 m 0.3.

The ground's texture is laid out from straight above. Parts steeper than about 57 degrees, such as the rim and the steps of the
highland, lie from the side in a strip beyond that. The bake paints both layouts into one picture (`ground_layout` in
`art/kit/unwrap.py`).

### Fixed cameras

`views` in `layout.json` are cameras for pictures to compare: `/scene-preview?view=cafe`. Each has `position`, `target`, `lens` (for
a picture 36 mm wide), `focus` and `fstop`. The street lamps keep clear of them, so moving one moves lamps. The visitor's own
camera is in `src/scene/orbit.ts`.

`node art/run-blender.mjs art/check-export.py --round 8 --looks day` draws the exported files from eight sides, far and near.

`node art/run-blender.mjs art/land/clearance.py` writes `public/scene/land/clearance.json`: the highest point of everything that
stands still, per square metre, moving scenery with all it sweeps. It bakes nothing and needs no GPU. Run it after moving,
adding or reshaping anything, and commit the file: the browser keeps its camera 1.5 m above what it says, and near things over
what stands between it and its target (`src/scene/clearance.ts`). Two runs differ by one step of 25 cm in about one cell of a
hundred, because bevelled stones never come out quite the same.

`node art/run-blender.mjs art/land/drive-map.py` writes `public/scene/land/drive-map.json` for play: the height of the ground,
what stands on it in layers, where the scooter may not go, and how much sun reaches him in each look. It bakes nothing and needs
no GPU. Run it after the same changes as `clearance.py`, and also when the ground, the road, the rider's size or a look's sun
changes; commit the file and run `pnpm test`, which drives on it.

`node art/run-blender.mjs art/check-ride.py` drives the rider's real outline round the road and lists what it touches. Run it
after moving anything beside the road.

## Exported files

`dawn.json`, `day.json`, `dusk.json` and `night.json` list the files of one look with their sizes. Every other name carries a
hash of its content, so it can be cached forever; the manifests cannot (`next.config.ts` sets this).

The pictures `solid`, `ground` and the corner's `movers` come in three sizes from the same bake, averaged in linear light: as
baked, `-half` as wide and high, and `-quarter`. Everything else is shared by all.

| List in the manifest | Holds                                                                     |
| -------------------- | ------------------------------------------------------------------------- |
| `files`              | The first download of a computer, pictures at half size                   |
| `sharp`              | The full pictures, for a computer's first zoom in                         |
| `phone`              | Quarter pictures, in place of those of the same name in `files` on phones |
| `phone.sharp`        | The half pictures again, for a phone's first zoom in                      |

`src/scene/quality.ts` decides who is a phone and `src/scene/sharp-pictures.ts` puts the sharp pictures in place. A set without
`sharp` keeps what it has. `pnpm scene:shot <url> <out.jpg> --phone --zoom 1` loads the page as a phone, zooms in and reports how
many pictures of each size came.

The corner has all of these; another set has `model` and what it needs of `solid`, `ground` and `tints`.

| Role           | Holds                                                                                         |
| -------------- | --------------------------------------------------------------------------------------------- |
| `model`        | All geometry, shared by the looks: a packed GLB, see "Packed models"                          |
| `solid`        | Baked colour of buildings, props and people, for node `solid`                                 |
| `ground`       | Baked colour of node `ground`                                                                 |
| `tints`        | Bytes: baked colour per point or per plant, see below                                         |
| `movers`       | Plain colour of the rider and the cats, with creases darkened. Ordinary sRGB, shared by looks |
| `surroundings` | Round view from the rider's place, for reflections on movers and glass                        |
| `tone`         | Strip of 32 tiles that turns linear light into the stills' screen colour, exposure included   |

### Packed models

Files ending in `.pglb.gz` (each `model`, the characters, `water` and `falls`) hold a GLB whose numbers are rearranged so that
gzip finds more in them: 2367 kB for all eleven against 3908 kB as plain GLBs. Nothing is lost. `packed` in `art/kit/gltf.py`
writes them and checks that they unpack to the same bytes; `src/scene/unpack-model.ts` unpacks them in the browser, in 15 ms or
less per file on the art PC. Change both together and raise the version (`PACKING`, `VERSION`): a reader refuses every other version
and every plain GLB.

After gunzipping, everything little-endian:

1. Head, 20 bytes: `PGLB`, version, bytes of the glTF text, bytes of the binary chunk, number of sections (32 bits each).
2. Per section, 12 bytes: rows (32 bits), step (16), method (8), bytes per number (8), columns (8), three empty bytes. A section is
   one buffer view, in the order of the GLB; each starts on a multiple of 4 there.
3. The glTF text as it is in the GLB.
4. The numbers of each section: the lowest bytes of the first column, of the second and so on, then the next higher bytes.

| Method | A number is                                                                                                             |
| ------ | ----------------------------------------------------------------------------------------------------------------------- |
| 0      | stored as it is                                                                                                         |
| 1      | the difference to the row above, wrapped to its width and folded: 0, -1, 1, -2 are 0, 1, 2, 3                           |
| 2      | how far it lies below the lowest number not used yet; for triangle corners, which mostly name a new point or a near one |

With a `step` above 1 the result is multiplied by it and capped at 65535, because `snapped` leaves positions and texture
coordinates on a coarser grid. The writer tries all of this for each section and keeps what gzip makes smallest.

**Light encoding.** `solid`, `ground`, `surroundings` and the colours in `tints` store `s = light / (light + range)` per
channel, with the sRGB curve on top. Decode: `light = range * s / (1 - s)`, where `s` is the linear value, which an
sRGB texture gives by itself. Cap `s` at 254.5/255. `range` is in the manifest, from `RANGE` in
`export.py`: it goes down as a look gets darker. Light is scene
linear with Rec. 709 primaries. Nothing clips: the lamp-lit right wall of the cafe keeps its detail at night.

**Tone.** Input per channel: `(log2(light) - log2Min) / (log2Max - log2Min)`, clamped. Red runs across a tile, green
down, blue picks the tile. The values are screen colours; do not apply the sRGB curve again. Everything drawn goes through
it, movers too, instead of a three.js tone mapping.

**Nodes.** Y is up. Texture rows start at the top, so load `solid`, `ground` and `movers` with `flipY = false` and
`surroundings` with the default. There is one texture layout per node (`uv`), so no second `channel` is needed.

- `solid`, `ground`: unlit, decoded texture. The browser reads it with `centroid` varyings (`EDGE_SAFE` in
  `src/scene/baked-materials.ts`): at the edge of a thin triangle the plain ones reach past its patch in the texture, which shows
  as single black pixels.
- `cores` (dark insides of crowns): unlit, one tint per vertex.
- `leaves`, `grass-*`, `flowers-*` and repeats: instanced, unlit: vertex colour x tint of the copy x its brightness step.
  Steps are `slots` bytes per copy at `slotOffset`, scaled by `slotTop` / 255; the vertex attribute `_slot` says which one to
  use. Repeats have `still` in the manifest, so the wind leaves them alone.
- Nodes with `motion` in their `extras`: moving scenery. Their meshes use the picture `solid`, or a material named after a
  kind of lamp.
- `glow-lamp`, `glow-string`, `glow-room` and material `glow-headlight`: unlit colour x `glows` in the manifest. They cast no
  shadow: the lamps hang inside them.
- `glass`: transparent, reflects `surroundings`.
- `rider` with `rider-scooter`, `rider-body`, `rider-head`, `rider-scarf`, `rider-cat`, `rider-flowers` and three
  `rider-wheel-*`, and `cafe-cat`: lit live by `lights` and `surroundings`. They leave no baked shadow.
- `cafe-sign`: empty node in the middle of the board. X runs along the text, +Y faces the reader and -Z is up; `extras` has
  the free width and height in metres.

**Manifest.** `lights` are in three.js units (lux for directional, candela for point). `shadow` names the light that throws
the movers' shadow and the colour to multiply the ground with inside it. The sky is not in it: the browser
paints its own from `src/scene/sky/sky-looks.ts`.

## Layout

| Path                                                           | Holds                               | In git |
| -------------------------------------------------------------- | ----------------------------------- | ------ |
| `art/*.py`                                                     | Scripts that bake and export        | yes    |
| `art/kit/`                                                     | Shapes, materials, camera and light | yes    |
| `art/scenes/`                                                  | One script per scene still          | yes    |
| `art/buildings/`, `art/props/`, `art/land/`, `art/characters/` | Models                              | yes    |
| `art/downloads/`                                               | CC0 models under 5 MB each          | yes    |
| `art/out/`                                                     | Renders and `.blend` files          | no     |
| `art/budget.json`                                              | Largest download per set            | yes    |
| `public/scene/`                                                | Exported web files                  | yes    |

A CC0 model of 5 MB or more is not committed: keep it in `art/out/` and record its URL and checksum in `SOURCES.md`.
No folder is named `build` or `dist`; agents cannot read those.

## Naming and units

- Files and folders: kebab-case. Blender objects and materials: kebab-case, by what they are (`cafe-awning`).
- 1 Blender unit is 1 metre.
- Blender is Z up. Exports are Y up, as three.js expects.
