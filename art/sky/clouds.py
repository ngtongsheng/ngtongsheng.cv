"""Round cumulus clouds, each rendered once as a soft volume: how it catches light from the left, from the right, and how
much it covers. The browser mixes and colours them (src/scene/sky/clouds.ts)."""

import math
import os
import tempfile

import bpy
import numpy as np
import openvdb

from kit.studio import quality

# Every picture is two wide and one high in the cloud's own units, and as many pixels as this.
WIDTH, HEIGHT = 768, 384
VOXEL = 1 / 150
# Behind the viewer's shoulder, so either side also shows some of its lit front.
FROM_LEFT, FROM_RIGHT = (-0.72, -0.44, 0.53), (0.72, -0.44, 0.53)
# The wide view looks down on most of them.
TILT = math.radians(12)

# Large lumps along the base as (across, depth, height of the middle, radius), and the seed of the smaller ones.
SHAPES = {
    "heap": (
        11,
        [(-0.52, 0, 0.2, 0.17), (-0.25, 0.04, 0.3, 0.24), (0.06, 0, 0.38, 0.28), (0.36, 0.03, 0.26, 0.22), (0.6, 0, 0.17, 0.14)],
    ),
    "tower": (
        23,
        [(-0.36, 0, 0.19, 0.16), (-0.12, 0.02, 0.34, 0.23), (0.0, 0, 0.55, 0.2), (0.2, 0.03, 0.28, 0.22), (0.44, 0, 0.16, 0.13)],
    ),
    "bank": (
        37,
        [
            (-0.72, 0, 0.15, 0.12),
            (-0.5, 0.03, 0.23, 0.18),
            (-0.22, 0, 0.2, 0.17),
            (0.04, 0.02, 0.25, 0.2),
            (0.32, 0, 0.32, 0.22),
            (0.56, 0.03, 0.21, 0.17),
            (0.75, 0, 0.14, 0.1),
        ],
    ),
    "saddle": (
        41,
        [(-0.55, 0, 0.27, 0.21), (-0.28, 0.02, 0.21, 0.17), (0.02, 0, 0.18, 0.15), (0.3, 0.02, 0.33, 0.25), (0.6, 0, 0.19, 0.15)],
    ),
    "slope": (
        59,
        [(-0.42, 0.02, 0.41, 0.25), (-0.68, 0, 0.21, 0.15), (-0.12, 0, 0.29, 0.22), (0.18, 0.02, 0.21, 0.17), (0.45, 0, 0.15, 0.13), (0.68, 0, 0.12, 0.08)],
    ),
    "puff": (71, [(-0.3, 0, 0.26, 0.2), (0.05, 0, 0.36, 0.27), (0.38, 0, 0.24, 0.18)]),
}
BASE = 0.09


def _lumps(seed, large):
    """The large lumps with smaller ones budding off their tops and sides, twice over."""
    rng = np.random.default_rng(seed)
    every = [np.array(lump, float) for lump in large]
    parents = every
    for count, low, high in ((9, 0.38, 0.62), (5, 0.34, 0.52)):
        buds = []
        for across, depth, height, radius in parents:
            for _ in range(count):
                turn, rise = rng.uniform(0, 2 * math.pi), rng.uniform(-0.1, 1)
                flat = math.sqrt(1 - rise * rise)
                aim = np.array([math.cos(turn) * flat, math.sin(turn) * flat, rise])
                size = radius * rng.uniform(low, high)
                buds.append(np.array([*(np.array([across, depth, height]) + aim * radius * 0.86), size]))
        every, parents = every + buds, buds
    return every


def _noise(shape, cells, rng):
    """Smooth random values from -1 to 1 on a grid, with about `cells` bumps per unit of length."""
    out = rng.uniform(-1, 1, [math.ceil(n * VOXEL * cells) + 2 for n in shape]).astype(np.float32)
    for axis, n in enumerate(shape):
        at = np.arange(n) * VOXEL * cells
        low = at.astype(int)
        part = (at - low) ** 2 * (3 - 2 * (at - low))
        part = part.astype(np.float32).reshape([-1 if k == axis else 1 for k in range(3)])
        out = out.take(low, axis) * (1 - part) + out.take(low + 1, axis) * part
    return out


def _density(seed, large):
    """How thick the cloud is on a grid from (-1, -0.5, 0) to (1, 0.5, 1)."""
    axes = [np.arange(low, high, VOXEL, dtype=np.float32) for low, high in ((-1, 1), (-0.5, 0.5), (0, 1))]
    gap = np.full([len(axis) for axis in axes], 0.3, np.float32)
    blend = 0.03
    for *middle, radius in _lumps(seed, large):
        spans = [
            slice(*np.searchsorted(axis, (at - radius - 0.12, at + radius + 0.12))) for axis, at in zip(axes, middle)
        ]
        x, y, z = np.meshgrid(*(axis[span] - at for axis, span, at in zip(axes, spans, middle)), indexing="ij")
        near = np.sqrt(x * x + y * y + z * z) - radius
        old = gap[tuple(spans)]
        mix = np.clip(0.5 + 0.5 * (old - near) / blend, 0, 1)
        gap[tuple(spans)] = old * (1 - mix) + near * mix - blend * mix * (1 - mix)
    # Rounded bumps with creases between them, and a base that is nearly flat.
    rng = np.random.default_rng(seed + 1)
    for cells, size in ((7, 0.034), (15, 0.018)):
        gap -= size * (np.abs(_noise(gap.shape, cells, rng)) * 2 - 0.5)
    under = BASE + 0.03 * _noise(gap.shape, 5, rng) - axes[2]
    gap = np.maximum(gap, under * 0.7)
    # The skin thins out toward the edge, the base more than the top.
    skin = 0.05 + 0.06 * np.clip(1 - (axes[2] - BASE) / 0.2, 0, 1)
    body = np.clip(-gap / skin, 0, 1)
    return body * body * (3 - 2 * body)


def _volume(name, density, folder):
    grid = openvdb.FloatGrid()
    grid.copyFromArray(density, tolerance=1e-3)
    grid.name = "density"
    grid.transform = openvdb.createLinearTransform(VOXEL)
    path = os.path.join(folder, f"{name}.vdb")
    openvdb.write(path, grids=[grid])
    cloud = bpy.data.volumes.new("cloud")
    cloud.filepath = path
    body = bpy.data.objects.new("cloud", cloud)
    body.location = (-1, -0.5, 0)
    bpy.context.scene.collection.objects.link(body)
    made = bpy.data.materials.new("cloud")
    made.use_nodes = True
    tree = made.node_tree
    tree.nodes.clear()
    thick = tree.nodes.new("ShaderNodeAttribute")
    thick.attribute_name = "density"
    much = tree.nodes.new("ShaderNodeMath")
    much.operation = "MULTIPLY"
    much.inputs[1].default_value = 60
    tree.links.new(thick.outputs["Fac"], much.inputs[0])
    scatter = tree.nodes.new("ShaderNodeVolumeScatter")
    scatter.inputs["Color"].default_value = (0.985, 0.985, 0.985, 1)
    tree.links.new(much.outputs[0], scatter.inputs["Density"])
    out = tree.nodes.new("ShaderNodeOutputMaterial")
    tree.links.new(scatter.outputs[0], out.inputs["Volume"])
    cloud.materials.append(made)
    return body


def _stage():
    """An empty black world, a flat camera and one sun."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    quality(128)
    scene.cycles.seed = 5
    scene.cycles.max_bounces = scene.cycles.volume_bounces = 24
    scene.cycles.sample_clamp_indirect = 0
    scene.render.film_transparent = True
    scene.render.resolution_x, scene.render.resolution_y = WIDTH, HEIGHT
    scene.render.image_settings.file_format = "OPEN_EXR"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "32"
    lens = bpy.data.cameras.new("flat")
    lens.type, lens.ortho_scale = "ORTHO", 2
    view = bpy.data.objects.new("flat", lens)
    view.location = (0, -5 * math.cos(TILT), 0.5 + 5 * math.sin(TILT))
    view.rotation_euler = (math.pi / 2 - TILT, 0, 0)
    scene.collection.objects.link(view)
    scene.camera = view
    light = bpy.data.lights.new("sun", "SUN")
    light.energy, light.angle = 4, 0.3
    sun = bpy.data.objects.new("sun", light)
    scene.collection.objects.link(sun)
    return sun


def _picture(folder):
    """The light and the cover of one render, first row at the bottom."""
    scene = bpy.context.scene
    scene.render.filepath = os.path.join(folder, "cloud.exr")
    bpy.ops.render.render(write_still=True)
    image = bpy.data.images.load(scene.render.filepath)
    image.colorspace_settings.name = "Non-Color"
    pixels = np.empty(WIDTH * HEIGHT * 4, np.float32)
    image.pixels.foreach_get(pixels)
    bpy.data.images.remove(image)
    pixels = pixels.reshape(HEIGHT, WIDTH, 4)
    return pixels[..., :3].mean(axis=2), np.clip(pixels[..., 3], 0, 1)


def _spread(light, cover):
    """The light of the cloud itself, carried on past its edge so that no dark rim shows when it is scaled."""
    sums, weights = light, cover
    out = np.zeros_like(light)
    known = np.zeros_like(light)
    for reach in (0, 1, 2, 4, 8, 16, 32, 64, 128):
        for axis in (0, 1):
            if reach:
                sums, weights = (sum(np.roll(rows, k, axis) for k in (-reach, 0, reach)) / 3 for rows in (sums, weights))
        sure = np.clip(weights / 0.5 - 0.3, 0, 1) * (1 - known)
        out += sure * sums / np.maximum(weights, 1e-5)
        known += sure
    return out / np.maximum(known, 1e-5)


def pictures():
    """For each shape: light from the left, light from the right and cover, every one (HEIGHT, WIDTH) in 0..1."""
    from mathutils import Vector

    sun, made = _stage(), {}
    with tempfile.TemporaryDirectory() as folder:
        for name, (seed, large) in SHAPES.items():
            body = _volume(name, _density(seed, large), folder)
            lights = []
            for side in (FROM_LEFT, FROM_RIGHT):
                sun.rotation_euler = Vector(side).to_track_quat("Z", "Y").to_euler()
                light, cover = _picture(folder)
                lights.append(_spread(light, cover))
            edge = max(cover[0].max(), cover[-1].max(), cover[:, 0].max(), cover[:, -1].max())
            if edge > 0.02:
                raise RuntimeError(f"The cloud {name} is cut off by its picture: {edge:.2f} at the edge")
            made[name] = [*lights, cover]
            old = body.data
            bpy.data.objects.remove(body)
            bpy.data.volumes.remove(old)
    top = np.percentile(np.concatenate([p[k][p[2] > 0.5] for p in made.values() for k in (0, 1)]), 99.5)
    print(f"Brightest cloud light before scaling: {top:.3f}")
    return {name: [np.clip(left / top, 0, 1), np.clip(right / top, 0, 1), cover] for name, (left, right, cover) in made.items()}
