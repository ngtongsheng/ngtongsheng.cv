# Trial: image-to-3D on this PC

Loop 17, task 02, run 2026-12-24 on an RTX 5060 Ti (16 GB).

## Verdict: use for some

Use AI image-to-3D for organic character pieces (rider head, cats, villager head). Model hard-surface and simple
shapes in Blender scripts, or take them from CC0 packs: they come out cleaner and their colours stay under control.

| Piece       | Silhouette | Clean surface                                | Cozy style | Under 15k triangles | Decision        |
| ----------- | ---------- | -------------------------------------------- | ---------- | ------------------- | --------------- |
| Rider head  | good       | small pits on headband, round nub on back    | good       | yes, 12,000         | use             |
| Sitting cat | good       | black pits at whiskers, belly and tail       | good       | yes, 11,998         | use, patch pits |
| Coffee mug  | good       | clean, but band colour differs front to back | good       | yes, 12,000         | script instead  |

## Numbers

| Step                                   | Seconds per piece | Peak VRAM (GiB)              |
| -------------------------------------- | ----------------- | ---------------------------- |
| Image (FLUX.2 klein, 1024 px, 4 steps) | 11 to 13          | 8.5 reserved                 |
| Cut-out (BiRefNet, CPU)                | 7 to 19           | none                         |
| Mesh (TRELLIS)                         | 17 to 38          | 8.0 allocated, 13.0 reserved |
| Clean, bake, five renders (Blender)    | 15 to 21          | not measured                 |

About 1 to 1.5 minutes per piece, plus about 30 s of model loading per step. Without moving the samplers off the GPU
before the mesh decode, the mug reserved 22.1 GiB and spilled into system memory.

## Limits for tasks 03 and 04

- The front of a generated piece faces +Y in Blender.
- Colour only: no roughness or metal maps. Some shading from the input image stays in the base colour.
- Each GLB is 4 to 9 MB with 2048 px textures inside. Shrink textures and keep them as separate files (D5, P11).
- Parts are fused (headphones and head are one mesh).
- Only a head bust was tried for people; a full figure is untested. One seed per mesh.

## Renders

Not in git. Under `art/out/trials/`: `sheet-renders.png` (all pieces), `inputs/sheet-cut.png` (input images),
`<piece>/<piece>-view{0,90,180,270}.png`, `-clay.png`, `.glb`, `-basecolor.png`, `-normal.png`, and `raw/<piece>.ply`.
A copy is in `~/tools/trellis/renders/`.

## Licences

| Part                                           | Licence    | Gated |
| ---------------------------------------------- | ---------- | ----- |
| TRELLIS code and `TRELLIS-image-large` weights | MIT        | no    |
| DINOv2 image encoder                           | Apache-2.0 | no    |
| FLUX.2 klein 4B weights                        | Apache-2.0 | no    |
| BiRefNet background removal (rembg)            | MIT        | no    |
| FlexiCubes, spconv                             | Apache-2.0 | no    |
| utils3d, rembg                                 | MIT        | no    |

TRELLIS.2 was skipped (P4, P5): its image encoder `facebook/dinov3-vitl16-pretrain-lvd1689m` needs manual access
approval, and its default background remover `briaai/RMBG-2.0` is gated and non-commercial. The Windows build
downloads both from its author's own copies, which goes around the gate.

Only the TRELLIS mesh decoder runs, so the non-commercial rasterisers (`diff-gaussian-rasterization`, `nvdiffrast`)
are never installed. Colour is baked from vertex colours in Blender.

## Run again

The code lives outside the repo in `~/tools/trellis/` (about 27 GB with weights). In git-bash:

```sh
T=~/tools/trellis
git clone --recurse-submodules https://github.com/microsoft/TRELLIS.git $T/code # tried at 193e050
uv venv $T/venv --python 3.11
PY=$T/venv/Scripts/python.exe
uv pip install --python $PY torch==2.7.0 torchvision==0.22.0 xformers==0.0.30 \
  --index-url https://download.pytorch.org/whl/cu128
uv pip install --python $PY spconv-cu121==2.3.8 "numpy<2" pillow easydict scipy tqdm safetensors trimesh plyfile \
  rembg onnxruntime diffusers==0.37.1 "transformers>=4.56,<5" accelerate huggingface_hub \
  git+https://github.com/EasternJournalist/utils3d.git@9a4eb15e4021b67b12c460c7057d642626897ec8

export PYTHONPATH= PYTHONUTF8=1 HF_HOME=$T/hf TORCH_HOME=$T/torch U2NET_HOME=$T/u2net
O=art/out/trials
$PY art/trials/generate-images.py $O/inputs
$PY art/trials/generate-meshes.py $O/raw rider-head=$O/inputs/rider-head-1-cut.png \
  sitting-cat=$O/inputs/sitting-cat-2-cut.png coffee-mug=$O/inputs/coffee-mug-1-cut.png
node art/run-blender.mjs art/trials/clean-mesh.py $O/raw/sitting-cat.ply $O/sitting-cat sitting-cat
```

The two Python steps need the whole GPU. The local AI server is off by the owner's decision; do not start it afterwards.

## Source for each element of the corner (D1)

CC0 picks were chosen from their pages. Their shapes are not yet checked by eye; task 03 does that on download and
adds the `SOURCES.md` line.

| Element                      | Source                                                                                         |
| ---------------------------- | ---------------------------------------------------------------------------------------------- |
| Cafe building, sign, chimney | Blender script                                                                                 |
| Awning, string lights        | Blender script (no CC0 string lights found)                                                    |
| Giant mug                    | Blender script; the AI mug is the fallback                                                     |
| Outdoor table and chairs     | Blender script                                                                                 |
| Villager                     | AI head, scripted body                                                                         |
| Cafe cat, sidecar cat        | AI                                                                                             |
| Rider with headphones        | AI head; body, scooter and sidecar by script                                                   |
| Road                         | Blender script with the stone material                                                         |
| Street lamp                  | [Post Lantern](https://poly.pizza/m/ZSQ65S4lEu), Kay Lousberg                                  |
| Crates, barrels              | Quaternius [crate](https://poly.pizza/m/3VGWnZPXmG), [barrel](https://poly.pizza/m/ONdghDBByN) |
| Round tree, grass, flowers   | [KayKit Forest Nature Pack](https://kaylousberg.itch.io/kaykit-forest)                         |

| Material | Poly Haven (CC0)                                                     |
| -------- | -------------------------------------------------------------------- |
| Wood     | [brown_planks_09](https://polyhaven.com/a/brown_planks_09)           |
| Plaster  | [clay_plaster](https://polyhaven.com/a/clay_plaster), tinted         |
| Stone    | [cobblestone_floor_01](https://polyhaven.com/a/cobblestone_floor_01) |
| Roof     | [clay_roof_tiles_02](https://polyhaven.com/a/clay_roof_tiles_02)     |
| Grass    | [grass_ground](https://polyhaven.com/a/grass_ground)                 |

Poly Haven materials are photo scans: use them softly (tint, low normal strength) so they sit with the chunky style.

Other CC0 options: [Stylized Nature MegaKit](https://quaternius.com/packs/stylizednaturemegakit.html),
[Universal Base Characters](https://quaternius.com/packs/universalbasecharacters.html),
[cat](https://poly.pizza/m/2f54vbV0In), [headphones](https://poly.pizza/m/PSsWSIAYIL),
[mug](https://poly.pizza/m/54cOZNS04L), [table](https://poly.pizza/m/yYEEJzKxb4),
[street light](https://poly.pizza/m/nFwrlcLvM5), [City Builder Bits](https://kaylousberg.itch.io/city-builder-bits).
Tiny Treats sets are CC0 but the useful one is paid. Kenney pages refused the automated check.
