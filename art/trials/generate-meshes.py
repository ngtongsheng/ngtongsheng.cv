"""TRELLIS image to vertex-coloured mesh. Setup: art/trials/README.md.

Usage: python art/trials/generate-meshes.py <out_dir> <name=cutout.png>...

Only the mesh decoder runs, so no non-commercial rasteriser (diff-gaussian-rasterization, nvdiffrast) is needed.
"""
import os
import sys
import time

os.environ["ATTN_BACKEND"] = "xformers"
os.environ["SPARSE_ATTN_BACKEND"] = "xformers"
os.environ["SPCONV_ALGO"] = "native"
sys.path.insert(0, os.environ.get("TRELLIS_CODE", os.path.expanduser("~/tools/trellis/code")))

import types

# The package imports the text-to-3D pipeline eagerly; it alone needs open3d, so replace that module.
stub = types.ModuleType("trellis.pipelines.trellis_text_to_3d")
stub.TrellisTextTo3DPipeline = None
sys.modules[stub.__name__] = stub
# FlexiCubes takes only an argument checker from kaolin.
testing = types.ModuleType("kaolin.utils.testing")
testing.check_tensor = lambda *args, **kwargs: True
sys.modules["kaolin"] = sys.modules["kaolin.utils"] = types.ModuleType("kaolin")
sys.modules[testing.__name__] = testing

import torch
import trimesh
from huggingface_hub import snapshot_download
from PIL import Image
from trellis.pipelines import TrellisImageTo3DPipeline

SEED = 1

out = sys.argv[1]
os.makedirs(out, exist_ok=True)
SAMPLERS = (
    "image_cond_model",
    "sparse_structure_flow_model",
    "sparse_structure_decoder",
    "slat_flow_model",
)


@torch.no_grad()
def generate(image):
    """pipeline.run, with the samplers moved off the GPU before the memory-hungry mesh decode (16 GB card)."""
    for part in SAMPLERS:
        pipe.models[part].cuda()
    cond = pipe.get_cond([pipe.preprocess_image(image)])
    torch.manual_seed(SEED)
    latent = pipe.sample_slat(cond, pipe.sample_sparse_structure(cond, 1, {}), {})
    for part in SAMPLERS:
        pipe.models[part].cpu()
    torch.cuda.empty_cache()
    return pipe.decode_slat(latent, ["mesh"])["mesh"][0]


start = time.time()
pipe = TrellisImageTo3DPipeline.from_pretrained(
    snapshot_download("microsoft/TRELLIS-image-large", allow_patterns=["pipeline.json", "ckpts/*"])
)
for unused in ("slat_decoder_gs", "slat_decoder_rf"):
    del pipe.models[unused]
pipe.cuda()
print(f"load: {time.time() - start:.1f} s", flush=True)
for item in sys.argv[2:]:
    name, path = item.split("=", 1)
    torch.cuda.reset_peak_memory_stats()
    start = time.time()
    mesh = generate(Image.open(path))
    colors = (mesh.vertex_attrs[:, :3].clamp(0, 1) * 255).byte().cpu().numpy()
    trimesh.Trimesh(
        vertices=mesh.vertices.cpu().numpy(), faces=mesh.faces.cpu().numpy(), vertex_colors=colors, process=False
    ).export(os.path.join(out, f"{name}.ply"))
    print(
        f"{name}: {time.time() - start:.1f} s, peak VRAM allocated {torch.cuda.max_memory_allocated() / 2**30:.2f} "
        f"GiB, reserved {torch.cuda.max_memory_reserved() / 2**30:.2f} GiB, {len(mesh.faces)} triangles",
        flush=True,
    )
