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

The GPU is shared with the local AI server: check `nvidia-smi` before a render or bake, stop the server if the job
needs its memory and start it again afterwards. Never stop another session's training or bake. One bake at a time.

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
