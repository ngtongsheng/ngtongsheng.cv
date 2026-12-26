"""Renders the factory cube with Cycles on the GPU (OptiX) to prove headless rendering.

Usage: node art/run-blender.mjs art/smoke.py [out.png]
"""

import os
import sys

import bpy

args = sys.argv[sys.argv.index("--") + 1 :]
default_out = os.path.join(os.path.dirname(__file__), "out", "smoke.png")
out = os.path.abspath(args[0] if args else default_out)

preferences = bpy.context.preferences.addons["cycles"].preferences
preferences.compute_device_type = "OPTIX"
preferences.refresh_devices()
for device in preferences.devices:
    device.use = device.type == "OPTIX"
gpus = [device.name for device in preferences.devices if device.use]
if not gpus:
    raise RuntimeError("No OptiX device")

scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.device = "GPU"
scene.cycles.samples = 16
scene.render.resolution_x = 256
scene.render.resolution_y = 256
scene.render.filepath = out
bpy.ops.render.render(write_still=True)

if not os.path.isfile(out):
    raise RuntimeError(f"No image at {out}")
print(f"Rendered on {', '.join(gpus)} to {out}")
