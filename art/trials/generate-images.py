"""FLUX.2 klein 4B text to image, then BiRefNet cut-out. Setup: art/trials/README.md.

Usage: python art/trials/generate-images.py <out_dir>
"""
import os
import sys
import time

import torch
from diffusers import Flux2KleinPipeline
from huggingface_hub import snapshot_download
from PIL import Image
from rembg import new_session, remove

STYLE = (
    "3D render in a cozy animated-film style, soft rounded chunky shapes, matte hand-painted materials, "
    "warm colors, single object centered and fully visible, three-quarter view from slightly above, "
    "plain white background, soft even studio light, no cast shadow"
)
PIECES = {
    "rider-head": "Head and neck bust of a friendly cartoon scooter rider with short brown hair, simple dot eyes "
    "and a small smile, wearing big chunky over-ear headphones with teal ear cups",
    "sitting-cat": "A cute plump orange tabby cat sitting upright, full body, tail curled around its front paws",
    "coffee-mug": "A giant chunky ceramic coffee mug with a thick rounded handle, cream glaze with one wide "
    "terracotta band, filled with coffee topped with a latte heart",
}
SEEDS = [1, 2]

out = sys.argv[1]
os.makedirs(out, exist_ok=True)
# The repo also ships a single-file copy of the transformer; take only the diffusers folders.
weights = snapshot_download(
    "black-forest-labs/FLUX.2-klein-4B",
    allow_patterns=["model_index.json", "scheduler/*", "text_encoder/*", "tokenizer/*", "transformer/*", "vae/*"],
)
pipe = Flux2KleinPipeline.from_pretrained(weights, torch_dtype=torch.bfloat16)
pipe.enable_model_cpu_offload()
torch.cuda.reset_peak_memory_stats()
for name, subject in PIECES.items():
    for seed in SEEDS:
        start = time.time()
        image = pipe(
            prompt=f"{subject}. {STYLE}",
            height=1024,
            width=1024,
            guidance_scale=1.0,
            num_inference_steps=4,
            generator=torch.Generator("cpu").manual_seed(seed),
        ).images[0]
        image.save(os.path.join(out, f"{name}-{seed}.png"))
        print(f"{name} seed {seed}: {time.time() - start:.1f} s", flush=True)
print(f"peak VRAM reserved {torch.cuda.max_memory_reserved() / 2**30:.2f} GiB", flush=True)

del pipe
torch.cuda.empty_cache()
session = new_session("birefnet-general")
for name in PIECES:
    for seed in SEEDS:
        start = time.time()
        path = os.path.join(out, f"{name}-{seed}")
        remove(Image.open(path + ".png"), session=session).save(path + "-cut.png")
        print(f"cut {name} {seed}: {time.time() - start:.1f} s", flush=True)
