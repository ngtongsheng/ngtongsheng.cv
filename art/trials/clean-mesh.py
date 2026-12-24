"""Cleans a generated mesh: remesh, decimate, normals, UV, re-bake, render, export.

Usage: node art/run-blender.mjs art/trials/clean-mesh.py <in.ply> <out_dir> <name>
"""

import json
import math
import os
import sys

import bmesh
import bpy
from mathutils import Vector

TARGET_TRIANGLES = 12000
TEXTURE_SIZE = 2048

source, out, name = sys.argv[sys.argv.index("--") + 1 :]
os.makedirs(out, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
preferences = bpy.context.preferences.addons["cycles"].preferences
preferences.compute_device_type = "OPTIX"
preferences.refresh_devices()
for device in preferences.devices:
    device.use = device.type == "OPTIX"
scene.cycles.device = "GPU"


def select(active, *others):
    bpy.ops.object.select_all(action="DESELECT")
    for other in others:
        other.select_set(True)
    active.select_set(True)
    bpy.context.view_layer.objects.active = active


def triangles(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


bpy.ops.wm.ply_import(filepath=os.path.abspath(source))
high = bpy.context.active_object
high.name = f"{name}-high"
raw_triangles = triangles(high)
size = max(high.dimensions)
high.location -= sum((high.matrix_world @ Vector(c) for c in high.bound_box), Vector()) / 8
select(high)
bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)

low = high.copy()
low.data = high.data.copy()
low.name = name
scene.collection.objects.link(low)
select(low)
low.data.remesh_voxel_size = size / 220
bpy.ops.object.voxel_remesh()

# Drop floating crumbs and the small inner shells the generator leaves behind.
mesh = bmesh.new()
mesh.from_mesh(low.data)
seen, islands = set(), []
for face in mesh.faces:
    if face in seen:
        continue
    seen.add(face)
    island, stack = [], [face]
    while stack:
        current = stack.pop()
        island.append(current)
        for edge in current.edges:
            for near in edge.link_faces:
                if near not in seen:
                    seen.add(near)
                    stack.append(near)
    islands.append(island)
total = len(mesh.faces)
crumbs = [f for island in islands if len(island) < total * 0.01 for f in island]
bmesh.ops.delete(mesh, geom=crumbs, context="FACES")
bmesh.ops.triangulate(mesh, faces=mesh.faces)
bmesh.ops.recalc_face_normals(mesh, faces=mesh.faces)
mesh.to_mesh(low.data)
mesh.free()

decimate = low.modifiers.new("decimate", "DECIMATE")
decimate.ratio = min(1.0, TARGET_TRIANGLES / triangles(low))
bpy.ops.object.modifier_apply(modifier=decimate.name)
bpy.ops.object.shade_smooth()

bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.003)
bpy.ops.object.mode_set(mode="OBJECT")

source_material = bpy.data.materials.new("vertex-colors")
source_material.use_nodes = True
nodes = source_material.node_tree.nodes
nodes.clear()
attribute = nodes.new("ShaderNodeVertexColor")
attribute.layer_name = high.data.color_attributes[0].name
emission = nodes.new("ShaderNodeEmission")
output = nodes.new("ShaderNodeOutputMaterial")
source_material.node_tree.links.new(attribute.outputs["Color"], emission.inputs["Color"])
source_material.node_tree.links.new(emission.outputs["Emission"], output.inputs["Surface"])
high.data.materials.clear()
high.data.materials.append(source_material)

material = bpy.data.materials.new(name)
material.use_nodes = True
nodes, links = material.node_tree.nodes, material.node_tree.links
shader = nodes["Principled BSDF"]
shader.inputs["Roughness"].default_value = 0.8
low.data.materials.clear()
low.data.materials.append(material)


def bake(kind, label, colorspace):
    image = bpy.data.images.new(f"{name}-{label}", TEXTURE_SIZE, TEXTURE_SIZE, alpha=False)
    image.colorspace_settings.name = colorspace
    node = nodes.new("ShaderNodeTexImage")
    node.image = image
    nodes.active = node
    select(low, high)
    bpy.ops.object.bake(
        type=kind, use_selected_to_active=True, cage_extrusion=size * 0.03, max_ray_distance=size * 0.08, margin=8
    )
    image.filepath_raw = os.path.join(out, f"{name}-{label}.png")
    image.file_format = "PNG"
    image.save()
    return node


scene.cycles.samples = 4
color = bake("EMIT", "basecolor", "sRGB")
normal = bake("NORMAL", "normal", "Non-Color")
links.new(color.outputs["Color"], shader.inputs["Base Color"])
normal_map = nodes.new("ShaderNodeNormalMap")
links.new(normal.outputs["Color"], normal_map.inputs["Color"])
links.new(normal_map.outputs["Normal"], shader.inputs["Normal"])
high.hide_render = True

select(low)
bpy.ops.export_scene.gltf(filepath=os.path.join(out, f"{name}.glb"), use_selection=True)

world = bpy.data.worlds.new("neutral")
world.use_nodes = True
background = world.node_tree.nodes["Background"]
background.inputs["Color"].default_value = (0.5, 0.5, 0.5, 1)
background.inputs["Strength"].default_value = 0.9
scene.world = world
sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
sun.data.energy = 2.0
sun.data.angle = math.radians(25)
scene.collection.objects.link(sun)
camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
camera.data.lens = 80
scene.collection.objects.link(camera)
scene.camera = camera
scene.view_settings.view_transform = "Standard"
scene.cycles.samples = 48
scene.render.resolution_x = scene.render.resolution_y = 640

radius = max((low.matrix_world @ Vector(c)).length for c in low.bound_box)
distance = radius / math.sin(camera.data.angle / 2) * 1.02


def render(azimuth, label):
    a, e = math.radians(azimuth), math.radians(18)
    camera.location = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * distance
    camera.rotation_euler = (-camera.location).to_track_quat("-Z", "Y").to_euler()
    sun.rotation_euler = (math.radians(50), 0, a - math.radians(35))
    scene.render.filepath = os.path.join(out, f"{name}-{label}.png")
    bpy.ops.render.render(write_still=True)


for azimuth in (0, 90, 180, 270):
    render(azimuth, f"view{azimuth}")
for link in list(shader.inputs["Base Color"].links) + list(shader.inputs["Normal"].links):
    links.remove(link)
shader.inputs["Base Color"].default_value = (0.6, 0.6, 0.6, 1)
render(30, "clay")

stats = {
    "name": name,
    "raw_triangles": raw_triangles,
    "triangles": triangles(low),
    "glb_kb": round(os.path.getsize(os.path.join(out, f"{name}.glb")) / 1024),
}
print("STATS " + json.dumps(stats))
