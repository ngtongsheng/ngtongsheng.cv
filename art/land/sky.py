"""Clouds that drift below and behind the floating island, and the smoke over the chimney."""

import math

import bpy
from mathutils import Vector

from kit.shaping import Shape, copy_of, source, transform


def _cloud(seed):
    shape = Shape(f"cloud-{seed}", seed=140 + seed)
    rng = shape.random
    lumps = []
    for k in range(11):
        x = -5.5 + k * 1.1 + rng.uniform(-0.4, 0.4)
        r = 0.6 + 1.3 * (1 - (x / 6.6) ** 2) * rng.uniform(0.6, 1.0)
        lumps.append(("ball", (x, 0, r * 0.35), (r * 1.3, r, r * 0.7)))
        # Smaller puffs budding off the top and the near side.
        for _ in range(6):
            a, b = rng.uniform(0, math.pi), rng.uniform(-1.5, 0.3)
            s = r * rng.uniform(0.16, 0.42)
            lumps.append(
                (
                    "ball",
                    (x + math.cos(a) * r * 1.05, math.sin(b) * r * 0.8, r * 0.35 + math.sin(a) * r * 0.66),
                    (s, s, s * 0.9),
                )
            )
    shape.sculpt(lumps, "cloud", lambda v: (0.93, 0.92, 0.95), voxel=0.1, smooth=1, triangles=2600)
    return source(shape)


def clouds(collection):
    kinds = [_cloud(k) for k in range(3)]
    for i, (x, y, z, scale, turn) in enumerate(
        [
            (-34, 70, -5.5, 2.3, 0.1),
            (-8, 95, -8.0, 2.8, 0.0),
            (17, 78, -2.6, 1.7, -0.15),
            (36, 88, -9.0, 2.9, 0.2),
            (30, 60, 0.2, 0.8, 0.3),
            (6, 58, -9.5, 1.6, 0.2),
            (-22, 60, 0.4, 0.7, 0.1),
        ]
    ):
        copy_of(kinds[i % 3], collection, transform((x, y, z), (0, 0, turn), scale))


def smoke(collection, mouth):
    """A soft, bending plume. For stills only: the browser animates its own."""
    plume = bpy.data.meshes.new("smoke")
    bounds = Shape("smoke-bounds")
    bounds.box((2.6, 1.4, 2.6), (0.75, 0, 1.25), "cloud", 0xFFFFFF, bevel=0.0001)
    plume.from_pydata(bounds.verts, [], bounds.faces)
    haze = bpy.data.materials.new("smoke")
    haze.use_nodes = True
    tree = haze.node_tree
    tree.nodes.clear()

    def math_node(operation, a, b=0.0):
        node = tree.nodes.new("ShaderNodeMath")
        node.operation = operation
        for socket, value in zip(node.inputs, (a, b)):
            if isinstance(value, bpy.types.NodeSocket):
                tree.links.new(value, socket)
            else:
                socket.default_value = value
        return node.outputs[0]

    place = tree.nodes.new("ShaderNodeTexCoord").outputs["Object"]
    axis = tree.nodes.new("ShaderNodeSeparateXYZ")
    tree.links.new(place, axis.inputs[0])
    x, y, z = axis.outputs
    # The plume leans with the wind and widens as it climbs.
    bend = math_node("MULTIPLY", math_node("POWER", math_node("MAXIMUM", z, 0.0), 1.6), 0.3)
    sway = math_node("MULTIPLY", math_node("SINE", math_node("MULTIPLY", z, 3.4)), 0.09)
    off = math_node("SUBTRACT", x, math_node("ADD", bend, sway))
    reach = math_node("SQRT", math_node("ADD", math_node("MULTIPLY", off, off), math_node("MULTIPLY", y, y)))
    width = math_node("ADD", math_node("MULTIPLY", z, 0.15), 0.1)
    puffs = tree.nodes.new("ShaderNodeTexNoise")
    puffs.inputs["Scale"].default_value = 3.2
    puffs.inputs["Detail"].default_value = 3
    tree.links.new(place, puffs.inputs["Vector"])
    ragged = math_node(
        "ADD",
        math_node("DIVIDE", reach, width),
        math_node("MULTIPLY", math_node("SUBTRACT", puffs.outputs[0], 0.5), 2.6),
    )
    body = math_node("MAXIMUM", math_node("SUBTRACT", 1.0, ragged), 0.0)
    fade = math_node("MAXIMUM", math_node("SUBTRACT", 1.0, math_node("DIVIDE", z, 2.4)), 0.0)
    thick = math_node("MULTIPLY", math_node("MULTIPLY", body, fade), 7.0)
    volume = tree.nodes.new("ShaderNodeVolumePrincipled")
    volume.inputs["Color"].default_value = (0.95, 0.93, 0.92, 1)
    tree.links.new(thick, volume.inputs["Density"])
    out = tree.nodes.new("ShaderNodeOutputMaterial")
    tree.links.new(volume.outputs[0], out.inputs["Volume"])
    plume.materials.append(haze)
    cloud = bpy.data.objects.new("smoke", plume)
    cloud.location = Vector(mouth)
    collection.objects.link(cloud)
