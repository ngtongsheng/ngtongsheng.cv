"""Turns the arrays from art/bake.py into the files the browser loads, with one JSON manifest per look.

Usage: node art/run-blender.mjs art/export.py [--set corner] [--looks dawn,day,dusk,night] [--quality 70]

Writes the files of public/scene/<set>/ anew, every picture in three sizes: soft ones for the first download and sharp ones for
the first zoom in. It fails when a look is over the set's share in art/budget.json. It writes
nothing when a look was not baked in the staged scene that is there now, or with other scripts. File names carry a hash of
their content. art/README.md explains the format.
"""

import argparse
import hashlib
import json
import os
import re
import sys

import bpy
import numpy as np

ART = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ART)

from kit import sets, studio
from kit.encoding import encode, save_image, to_bytes
from kit.gltf import Writer, packed, y_up, y_up_matrix
from kit.shaping import srgb
from kit.soup import flatten, pieces
from kit.staging import GLOWS
from kit.stamps import Bakes
from props import plants

# Grass covers most of the streaky lawn, so it can lose more than the walls and the props.
GROUND_QUALITY = {"dawn": 48, "day": 48, "dusk": 51, "night": 60}
# How the quality changes at half and at a quarter of the width. The lawn is the first to lose its grain at half size. The
# quarter is only seen from far away, on phones, where every kB of the first download counts.
SMALLER = {"solid": (1, 0.75), "ground": (1.15, 0.75), "movers": (1, 0.75)}
# The light that is stored as a half: the steps are finest around it. Nothing is lost below 500 times as much.
RANGE = {"dawn": 1.0, "day": 1.0, "dusk": 0.7, "night": 0.5}
# Blades, petals and leaf tips catch light differently, so each plant carries brightness steps next to its one colour.
SLOTS, SLOT_TOP = 9, 3.0
LUT_SIZE, LUT_STOPS = 32, (-10.0, 6.0)
SIGN = (2.8, 0.46)
# Height of the flower crate's soil on the scooter, in the rider's own frame (art/characters/rider.py).
BOUQUET_FOOT = 0.85
# The lantern's own iron base shades what stands under it. The browser's lamp has no base, so the movers get less of it.
SHADED = {"street-light": 0.45}
# Lamps shine paler on the movers than on the baked scene, or white coats and the white helmet turn pink.
PALE_LAMP = (1.0, 0.84, 0.8)
# What the movers are made of: (material kinds, base roughness, metalness, clear coat).
FINISHES = {
    "coat": (("paint", "gloss", "ceramic", "tile"), 0.32, 0.0, 1.0),
    "metal": (("metal",), 0.3, 1.0, 0.0),
    "satin": (("satin",), 0.5, 0.0, 0.0),
    "soft": (("fabric", "fur", "skin", "wood", "leaf", "plaster", "stone"), 0.85, 0.0, 0.0),
}


def arguments():
    parser = argparse.ArgumentParser()
    parser.add_argument("--set", default=sets.CORNER)
    parser.add_argument("--looks", default=",".join(sets.looks()))
    parser.add_argument("--quality", type=int, default=60)
    return parser.parse_args(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else [])


class Shelf:
    """The output folder. Every file is named after its content."""

    def __init__(self, folder):
        self.folder = folder
        os.makedirs(folder, exist_ok=True)
        # The folder may hold other files too, such as the layout.
        ours = rf"({'|'.join(sets.looks())})\.json|.+\.[0-9a-f]{{10}}\.[a-z.]+"
        for file in os.listdir(folder):
            if re.fullmatch(ours, file):
                os.remove(os.path.join(folder, file))

    def put(self, name, extension, content):
        file = f"{name}.{hashlib.sha256(content).hexdigest()[:10]}.{extension}"
        with open(os.path.join(self.folder, file), "wb") as out:
            out.write(content)
        return {"file": file, "bytes": len(content)}

    def image(self, name, extension, stored, quality):
        draft = os.path.join(self.folder, f"draft.{extension}")
        save_image(draft, stored, quality)
        with open(draft, "rb") as source:
            content = source.read()
        os.remove(draft)
        return self.put(name, extension, content)


def joined(corner_fields, tris):
    """Shares equal corners between triangles. Returns the picked corners and the new triangles."""
    rows = np.concatenate([np.round(field.reshape(len(tris) * 3, -1), 5) for field in corner_fields], axis=1)
    _, pick, back = np.unique(rows, axis=0, return_index=True, return_inverse=True)
    # Neighbours in the file stay neighbours on the model, which compresses and draws better.
    order = np.argsort(pick)
    place = np.empty_like(order)
    place[order] = np.arange(len(order))
    return pick[order], place[back.ravel()].reshape(-1, 3)


def flip(uv):
    """Blender counts texture rows from the bottom, glTF from the top."""
    return np.stack([uv[..., 0], 1 - uv[..., 1]], axis=-1)


class Model:
    """The geometry all looks share, and which points, plants and copies each look has to colour."""

    def __init__(self, shared):
        self.shared, self.gltf = shared, Writer()
        self.unlit = self.gltf.material(
            "baked",
            doubleSided=True,
            extensions={"KHR_materials_unlit": {}},
            pbrMetallicRoughness={"metallicFactor": 0},
        )
        self.clear = self.gltf.material(
            "glass",
            alphaMode="BLEND",
            doubleSided=True,
            pbrMetallicRoughness={"baseColorFactor": [1, 1, 1, 0.08], "metallicFactor": 0, "roughnessFactor": 0.03},
        )
        self.tinted = []

    def has(self, prefix):
        return any(name.startswith(prefix + ".") for name in self.shared.files)

    def soup(self, prefix):
        return {k.removeprefix(prefix + "."): self.shared[k] for k in self.shared.files if k.startswith(prefix + ".")}

    def textured(self, name, parent=None):
        s = self.soup(name)
        spots, uv = y_up(s["verts"])[s["tris"]], flip(s["uv"])
        pick, tris = joined([spots, uv], s["tris"])
        mesh, unpack = self.gltf.mesh(spots.reshape(-1, 3)[pick], [(tris, self.unlit)], uv=uv.reshape(-1, 2)[pick])
        self.gltf.node(name.replace(".", "-"), parent=parent, matrix=unpack, mesh=mesh)

    def point_coloured(self, name):
        s = self.soup(name)
        mesh, unpack = self.gltf.mesh(y_up(s["verts"]), [(s["tris"], self.unlit)])
        self.gltf.node(name, matrix=unpack, mesh=mesh)
        tris = s["tris"]

        def colour(light):
            total, count = np.zeros((len(s["verts"]), 3)), np.zeros(len(s["verts"]))
            np.add.at(total, tris.ravel(), light.reshape(-1, 3))
            np.add.at(count, tris.ravel(), 1)
            return total / np.maximum(count, 1)[:, None]

        self.tinted.append((name, name, colour, {}))

    def placed(self, name, frames, mesh_and_unpack, colour, group, fine=False, **notes):
        """Copies of one mesh. The 16-bit unpacking has to happen inside each copy's own frame."""
        mesh, unpack = mesh_and_unpack
        places = [y_up_matrix(frame) @ unpack for frame in frames]
        self.gltf.node(name, mesh=mesh, extensions=self.gltf.instances(places, fine))
        self.tinted.append((name, group, colour, {"slotTop": SLOT_TOP, **notes}))

    def leaves(self):
        s = self.soup("leaves")
        half = 0.46
        card = np.array(
            [(0, 0, 0), (0.32, half, 0.1), (0.72, half, 0.06), (1, 0, -0.1), (0.72, -half, 0.06), (0.32, -half, 0.1)]
        )
        tris = np.array([[0, 5, 1], [1, 5, 4], [1, 4, 2], [2, 4, 3]])
        made = self.gltf.mesh(y_up(card), [(tris, self.unlit)], slots=np.arange(6))
        seen, corners = s["seen"], s["tris"].ravel()

        def colour(light):
            """The colour of each leaf, and how bright each of its six points is next to that."""
            points = np.zeros((corners.max() + 1, 3))
            np.add.at(points, corners, light.reshape(-1, 3))
            points = (points / np.maximum(np.bincount(corners), 1)[:, None])[s["cards"]][seen]
            whole = points.mean(axis=1)
            return whole, points.sum(axis=2) / np.maximum(whole.sum(axis=1), 1e-6)[:, None]

        self.placed("leaves", s["frames"][seen], made, colour, "leaves")

    def clumps(self, group, kinds):
        """Grass or flowers: one mesh per kind, and per plant how much light it gets."""
        s = self.soup(group)
        starts = np.concatenate([[0], np.cumsum(s["sizes"])])
        for kind in sorted(set(s["kinds"].tolist())):
            verts, tris, tint, slot = kinds[kind]
            made = self.gltf.mesh(y_up(verts), [(tris, self.unlit)], colours=tint, slots=slot)
            rows = np.flatnonzero((s["kinds"] == kind) & s["seen"])
            high = verts[tris][..., 2] > 0.02
            own = tint[tris][high].sum(axis=0)
            belongs = [high & (slot[tris] == k) for k in range(SLOTS)]
            grey = [max(tint[tris][mask].sum(), 1e-9) for mask in belongs]

            def colour(light, rows=rows, high=high, own=own, belongs=belongs, grey=grey):
                light = np.where(s["turned"][:, None, None], light[:, ::-1], light)
                plants = [light[starts[r] : starts[r + 1]] for r in rows]
                whole = np.array([plant[high].sum(axis=0) / own for plant in plants])
                steps = np.array([[plant[mask].sum() / g for mask, g in zip(belongs, grey)] for plant in plants])
                overall = np.array([plant[high].sum() for plant in plants]) / own.sum()
                return whole, steps / np.maximum(overall, 1e-6)[:, None]

            self.placed(kind, s["frames"][rows], made, colour, group)

    def repeats(self):
        """Solid things that stand around more than once: one mesh each, and per copy how much light each side gets."""
        s = self.soup("repeats")
        starts = np.concatenate([[0], np.cumsum(s["sizes"])])
        for k, name in enumerate(self.shared["bases.name"].tolist()):
            base = self.soup(f"base{k}")
            seen = {r: s["seen"][starts[r] : starts[r + 1]] for r in np.flatnonzero(s["kinds"] == name)}
            rows = [r for r in seen if seen[r].any()]
            if not rows:
                continue
            used = np.any([seen[r] for r in rows], axis=0)
            corners, slots, own = base["tris"][used], sides_of(base)[used], base["own"][used].astype(np.float64)
            edges = base["verts"][corners]
            area = np.linalg.norm(np.cross(edges[:, 1] - edges[:, 0], edges[:, 2] - edges[:, 0]), axis=1)
            # Corners share a point of the mesh when they follow the same step; its colour is their mean.
            keys, tris = np.unique(corners * SLOTS + slots, return_inverse=True)
            tris = tris.reshape(-1, 3)
            colours = np.zeros((len(keys), 3))
            np.add.at(colours, tris.ravel(), own.reshape(-1, 3))
            colours /= np.bincount(tris.ravel())[:, None]
            made = self.gltf.mesh(
                y_up(base["verts"][keys // SLOTS]), [(tris, self.unlit)], colours=colours, slots=keys % SLOTS
            )

            def colour(light, rows=rows, seen=seen, used=used, slots=slots, area=area, shown=colours[tris]):
                return copy_light(
                    [light[starts[r] : starts[r + 1]][used] for r in rows],
                    [seen[r][used] for r in rows],
                    slots,
                    area,
                    shown,
                )

            frames = s["frames"][rows]
            self.placed(name.replace(".", "-"), frames, made, colour, "repeats", fine=True, slotTop=1.0, still=True)

    def turning(self):
        """Moving scenery: nodes of their own around their pivot, with the light of their resting place."""
        paints = {}
        k = 0
        while self.has(f"turning{k}"):
            piece = f"turning{k}"
            node = self.gltf.node(
                str(self.shared[f"{piece}.name"]),
                matrix=y_up_matrix(self.shared[f"{piece}.frame"]),
                extras=json.loads(str(self.shared[f"{piece}.motion"])),
            )
            if self.has(f"{piece}.body"):
                self.textured(f"{piece}.body", node)
            s = self.soup(f"{piece}.glow")
            for kind in sorted(set(s["kinds"].tolist())) if s else ():
                if kind not in paints:
                    paints[kind] = self.gltf.material(kind, doubleSided=True, extensions={"KHR_materials_unlit": {}})
                self.glowing(s, kind, paints[kind], f"{piece}.{kind}", node)
            k += 1

    def glowing(self, s, kind, paint, name, parent=None):
        used, tris = np.unique(s["tris"][s["kinds"] == kind], return_inverse=True)
        mesh, unpack = self.gltf.mesh(y_up(s["verts"][used]), [(tris.reshape(-1, 3), paint)], colours=s["tint"][used])
        self.gltf.node(name.replace(".", "-"), parent=parent, matrix=unpack, mesh=mesh)

    def lamps(self):
        s = self.soup("glow")
        for kind in GLOWS[:3]:
            if (s["kinds"] == kind).any():
                self.glowing(s, kind, self.unlit, kind)

    def glass(self):
        s = self.soup("glass")
        spots, normals = y_up(s["verts"])[s["tris"]], y_up(s["normals"])
        pick, tris = joined([spots, normals], s["tris"])
        mesh, unpack = self.gltf.mesh(
            spots.reshape(-1, 3)[pick], [(tris, self.clear)], normals=normals.reshape(-1, 3)[pick]
        )
        self.gltf.node("glass", matrix=unpack, mesh=mesh)

    def movers(self):
        paints = {"glass": self.clear}
        for name, (kinds, rough, metal, coat) in FINISHES.items():
            more = {}
            if coat:
                more["extensions"] = {
                    "KHR_materials_clearcoat": {"clearcoatFactor": coat, "clearcoatRoughnessFactor": 0.06}
                }
            made = self.gltf.material(
                f"mover-{name}", pbrMetallicRoughness={"metallicFactor": metal, "roughnessFactor": rough}, **more
            )
            paints.update(dict.fromkeys(kinds, made))
        paints["glow-headlight"] = self.gltf.material(
            "glow-headlight",
            extensions={"KHR_materials_unlit": {}},
            pbrMetallicRoughness={"baseColorFactor": [*srgb(0xFFF0B4), 1], "metallicFactor": 0},
        )
        self.gltf.doc["extensionsUsed"].append("KHR_materials_clearcoat")
        made = []
        for k in range(self.shared["parts.mesh"].max() + 1):
            s = self.soup(f"mover{k}")
            spots, normals, uv = y_up(s["verts"])[s["tris"]], y_up(s["normals"]), flip(s["uv"])
            pick, tris = joined([spots, normals, uv], s["tris"])
            paint = np.array([paints[kind] for kind in s["kinds"]])
            made.append(
                self.gltf.mesh(
                    spots.reshape(-1, 3)[pick],
                    [(tris[paint == index], int(index)) for index in np.unique(paint)],
                    normals=normals.reshape(-1, 3)[pick],
                    uv=uv.reshape(-1, 2)[pick],
                )
            )
        rider = self.gltf.node("rider", matrix=y_up_matrix(self.shared["rider.frame"]))
        for name, index, frame, rides in zip(
            *(self.shared[f"parts.{field}"] for field in ("name", "mesh", "frame", "rider"))
        ):
            node = self.gltf.node(str(name), parent=rider if rides else None, matrix=y_up_matrix(frame))
            mesh, unpack = made[index]
            self.gltf.node(f"{name}-mesh", parent=node, matrix=unpack, mesh=mesh)
        s = self.soup("bouquet")
        away = np.linalg.inv(self.shared["rider.frame"])
        own = s["verts"] @ away[:3, :3].T + away[:3, 3]
        spots = y_up(own)[s["tris"]]
        # The live lamps do not see the crate around the stems, so their feet are darkened here.
        shade = np.clip((own[:, 2] - BOUQUET_FOOT) / 0.18, 0.3, 1.0)[:, None]
        normals = s["normals"] @ self.shared["rider.frame"][:3, :3]
        normals = y_up(normals / np.linalg.norm(normals, axis=-1, keepdims=True))
        tint = (s["tint"] * shade)[s["tris"]]
        pick, tris = joined([spots, normals, tint], s["tris"])
        petal = self.gltf.material(
            "mover-flowers", doubleSided=True, pbrMetallicRoughness={"metallicFactor": 0, "roughnessFactor": 0.85}
        )
        mesh, unpack = self.gltf.mesh(
            spots.reshape(-1, 3)[pick],
            [(tris, petal)],
            normals=normals.reshape(-1, 3)[pick],
            colours=tint.reshape(-1, 3)[pick],
        )
        self.gltf.node("rider-flowers", parent=rider, matrix=unpack, mesh=mesh)
        self.gltf.node(
            "cafe-sign", matrix=y_up_matrix(self.shared["sign.frame"]), extras={"width": SIGN[0], "height": SIGN[1]}
        )


def base_plants(group):
    """The mesh of each kind of clump in its own space, taken from its first copy."""
    kinds = dict(zip([f"grass-{k}" for k in range(4)], plants.grass_kinds())) if group == "grass" else {}
    if group == "flowers":
        kinds = {item.name: item for item in plants.flower_kinds().values()}
    out = {}
    for name, item in kinds.items():
        bpy.context.scene.collection.objects.link(item)
        bpy.context.view_layer.update()
        soup = flatten(item, world=False)
        out[name] = (soup.verts, soup.tris, soup.points["tint"][:, :3], slots_of(soup))
    return out


def slots_of(soup):
    """Which brightness step each vertex follows: one per blade of grass; stems, blooms and leaves of flowers."""
    names, inverse, sizes = np.unique(pieces(soup), return_inverse=True, return_counts=True)
    slots, stems, leaves = np.zeros(len(names), int), 0, 0
    has_stems = "satin" in soup.kinds
    for k, size in enumerate(sizes):
        if not has_stems:
            slots[k] = k % SLOTS
        elif size == 6:
            slots[k] = 6 + leaves % 3
            leaves += 1
        elif size in (4, 7):
            slots[k] = 3 + (stems - 1) % 3
        else:
            slots[k] = stems % 3
            stems += 1
    return slots[inverse]


def sides_of(base):
    """Which brightness step each corner of a solid thing follows: its top, or one of four sides, low or high.

    It goes by the smoothed normal, so round things fade from step to step and boxes keep their edges."""
    x, y, z = np.moveaxis(base["normals"], -1, 0)
    side = np.where(abs(x) > abs(y), np.where(x > 0, 0, 1), np.where(y > 0, 2, 3))
    heights = base["verts"][base["tris"]][..., 2]
    low, high = base["verts"][:, 2].min(), base["verts"][:, 2].max()
    return np.where(z > 0.7, 0, 1 + side * 2 + (heights > (low + high) / 2))


def copy_light(lights, seen, slots, area, own):
    """The colour of the light on each copy, and how bright each of its steps is next to the brightest one."""
    colours, steps = [], []
    for light, shown in zip(lights, seen):
        # Faces nobody sees are often buried and black. They only count where a step has no other.
        share = (area * np.where(shown, 1, 1e-6))[:, None, None]
        whole = (light * share).sum(axis=(0, 1)) / np.maximum((own * share).sum(axis=(0, 1)), 1e-9)
        got, could = ((rows * share).sum(axis=-1) for rows in (light.astype(np.float64), own))
        # The mean is taken of how bright it looks. A plain one follows the few faces beside a lamp, and a street lamp's
        # whole post would shine by night.
        seen_as = got / np.maximum(got + could, 1e-12)
        looks = [(seen_as * could)[slots == k].sum() / max(could[slots == k].sum(), 1e-12) for k in range(SLOTS)]
        step = np.array([look / (1 - min(look, 0.999)) for look in looks])
        overall = got.sum() / max(could.sum(), 1e-12)
        top = max(step.max(), 1e-9)
        colours.append(whole * top / max(overall, 1e-9))
        steps.append(step / top)
    return np.array(colours), np.array(steps)


def tone_table(film, folder):
    """A strip of 32 tiles that turns linear light into the screen colour Blender shows, exposure included."""
    scene = bpy.context.scene
    studio.film(float(film[0]), str(film[1]))
    scene.render.dither_intensity = 0
    steps = 2.0 ** np.linspace(*LUT_STOPS, LUT_SIZE)
    blue, green, red = np.meshgrid(np.arange(LUT_SIZE), np.arange(LUT_SIZE), np.arange(LUT_SIZE), indexing="ij")
    cube = np.stack([steps[red], steps[green], steps[blue]], axis=-1)
    strip = cube.transpose(1, 0, 2, 3).reshape(LUT_SIZE, LUT_SIZE * LUT_SIZE, 3)[::-1]
    image = bpy.data.images.new("tone", LUT_SIZE * LUT_SIZE, LUT_SIZE, float_buffer=True, is_data=False)
    image.colorspace_settings.name = "Linear Rec.709"
    image.pixels.foreach_set(np.concatenate([strip, np.ones((*strip.shape[:2], 1))], axis=2).astype(np.float32).ravel())
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.compression = 100
    path = os.path.join(folder, "tone.png")
    image.save_render(path, scene=scene)
    with open(path, "rb") as source:
        return source.read()


def light_rows(lamps, key_light):
    """The real lamps for the movers, in three.js units. String bulbs, sign lamps and the one at the back door already show in the reflections."""
    out = []
    for name, kind, *numbers in lamps.tolist():
        x, y, z, ax, ay, az, red, green, blue, energy, size = map(float, numbers)
        if name in ("bulb-light", "sign-light", "kitchen-light"):
            continue
        is_sun = kind == "SUN"
        colour = (red, green, blue) if is_sun else PALE_LAMP
        row = {"name": name, "color": list(colour), "castShadow": name == key_light}
        if is_sun:
            row |= {"type": "directional", "direction": [ax, az, -ay], "intensity": energy}
        else:
            row |= {"type": "point", "position": [x, z, -y], "intensity": SHADED.get(name, 1.0) * energy / (4 * np.pi), "radius": size}
        out.append(row)
    return out


def rounded(value):
    if isinstance(value, float | np.floating):
        return round(float(value), 4)
    if isinstance(value, dict):
        return {key: rounded(inner) for key, inner in value.items()}
    return [rounded(inner) for inner in value] if isinstance(value, list | tuple | np.ndarray) else value


def halved(light):
    """Half as wide and half as high. Averaged while linear: stored values would come out too dark."""
    height, width, channels = light.shape
    return light.reshape(height // 2, 2, width // 2, 2, channels).mean(axis=(1, 3))


def three_sizes(shelf, role, name, linear, stored, quality):
    """The files of one picture at its full width, half of it and a quarter. `stored` turns linear values into those in a file."""
    half = halved(linear)
    sizes = zip(("", "-half", "-quarter"), (linear, half, halved(half)), (1, *SMALLER[role]))
    return [shelf.image(name + size, "avif", stored(pixels), round(quality * share)) for size, pixels, share in sizes]


def movers_pictures(shared, shelf, quality):
    creases = 1 - 0.75 * (1 - shared["movers.creases"].astype(np.float32))
    linear = shared["movers.colour"].astype(np.float32) * creases

    def plain(colour):
        # Movers have plain colours below 1, so they are stored as ordinary sRGB.
        shown = np.where(colour <= 0.0031308, colour * 12.92, 1.055 * np.maximum(colour, 1e-9) ** (1 / 2.4) - 0.055)
        return np.clip(shown, 0, 1)

    return three_sizes(shelf, "movers", "movers", linear, plain, quality)


def look_of_corner(baked, key_light):
    """What the whole picture shares; the other sets rely on the corner for it."""
    return {
        "tone": {"size": LUT_SIZE, "log2Min": LUT_STOPS[0], "log2Max": LUT_STOPS[1]},
        "glows": dict(zip(GLOWS, baked["glow"].tolist())),
        "lights": light_rows(baked["lamps"], key_light),
        "shadow": {"light": key_light, "tint": baked["shadow"].tolist()},
    }


def tint_bytes(tinted, baked, reach):
    """Colours and steps of every node, one after the other, and the table that finds them."""
    tints, blob = [], b""
    for node, group, colour_of, notes in tinted:
        colours, steps = colour_of(baked[group]), None
        if isinstance(colours, tuple):
            colours, steps = colours
        rows = to_bytes(encode(np.maximum(colours, 0), reach))
        tints.append({"node": node, "offset": len(blob), "count": len(rows)})
        blob += rows.tobytes()
        if steps is not None:
            tints[-1] |= {"slotOffset": len(blob), "slots": steps.shape[1], **notes}
            blob += to_bytes(steps / notes["slotTop"]).tobytes()
    return tints, blob


def model_of(shared, is_corner):
    made = Model(shared)
    for name in ("solid", "ground"):
        if made.has(name):
            made.textured(name)
    if made.has("cores"):
        made.point_coloured("cores")
    if made.has("leaves"):
        made.leaves()
    for name in ("grass", "flowers"):
        if made.has(name):
            made.clumps(name, base_plants(name))
    if made.has("repeats"):
        made.repeats()
    if made.has("glow"):
        made.lamps()
    if made.has("glass"):
        made.glass()
    made.turning()
    if is_corner:
        made.movers()
    return made


def main():
    options = arguments()
    part = sets.named(options.set)
    is_corner = part.name == sets.CORNER
    bakes, rigs, looks = Bakes(part.bake), sets.looks(), options.looks.split(",")
    if misfit := bakes.stage_misfit():
        sys.exit(f"The stage of {part.name} does not fit: {misfit}. Run pnpm scene:bake")
    if missing := [look for look in looks if not bakes.look_fits(look, rigs[look])]:
        sys.exit(f"{part.name} has no fitting bake for {', '.join(missing)}. Run pnpm scene:bake")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    shared = np.load(bakes.shared)
    shelf = Shelf(part.files)
    made = model_of(shared, is_corner)
    model = shelf.put("model", "pglb.gz", packed(made.gltf.bytes()))
    movers = movers_pictures(shared, shelf, options.quality) if is_corner else None

    too_big = []
    for look in looks:
        baked, reach = np.load(bakes.look(look)), RANGE[look]
        files, pictures = {"model": model}, {}
        for name, quality in (("solid", options.quality), ("ground", GROUND_QUALITY[look])):
            if name in baked.files:
                light = baked[name].astype(np.float32)
                pictures[name] = three_sizes(
                    shelf, name, f"{look}-{name}", light, lambda part, reach=reach: encode(part, reach), quality
                )
        tints, blob = tint_bytes(made.tinted, baked, reach)
        if blob:
            files["tints"] = shelf.put(f"{look}-tints", "bin", blob)
        if is_corner:
            pictures["movers"] = movers
            around = encode(baked["surroundings"], reach)
            files["surroundings"] = shelf.image(f"{look}-surroundings", "avif", around, 85)
            files["tone"] = shelf.put(f"{look}-tone", "png", tone_table(baked["film"], part.bake))
        full, half, quarter = ({name: sizes[k] for name, sizes in pictures.items()} for k in range(3))
        files |= half
        total = sum(entry["bytes"] for entry in [*files.values(), *full.values()])
        manifest = {
            "look": look,
            "files": files,
            # Take the place of the files of the same name on the first zoom in.
            "sharp": full,
            # The same two steps for phones, each half as wide.
            "phone": {**quarter, "sharp": half},
            "encoding": {"curve": "srgb", "formula": "light = range * s / (1 - s)", "range": reach},
            "tints": tints,
            **(look_of_corner(baked, rigs[look]["key"]) if is_corner else {}),
        }
        with open(os.path.join(part.files, f"{look}.json"), "w", encoding="utf-8", newline="\n") as out:
            json.dump(rounded(manifest), out, indent=2)
            out.write("\n")
        print(f"{part.name} by {look}: {total / 1e3:.0f} kB of {part.limit / 1e3:.0f} kB")
        for role, entry in files.items():
            print(f"  {role:13} {entry['bytes'] / 1e3:8.0f} kB  {entry['file']}")
        for size, entries in (("full", full), ("quarter", quarter)):
            for role, entry in entries.items():
                print(f"  {f'{size} {role}':13} {entry['bytes'] / 1e3:8.0f} kB  {entry['file']}")
        if total > part.limit:
            too_big.append(look)
    if too_big:
        sys.exit(f"{part.name} is over its share by {' and '.join(too_big)}")


if __name__ == "__main__":
    main()
