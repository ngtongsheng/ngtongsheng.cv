"""Triangles as plain arrays: flatten scene objects, split and turn faces, and build new meshes from the result."""

import bpy
import numpy as np

from kit.materials import material

POINT_FIELDS = {"tint": 4, "grain": 3, "hull": 3, "road": 1, "track": 1}


class Soup:
    """`verts` (n, 3), `tris` (m, 3), per-corner `normals` (m, 3, 3), `kinds` and `wear` per triangle, `points` per vertex."""

    def __init__(self, verts, tris, normals, kinds, wear, points):
        self.verts, self.tris, self.normals = verts, tris, normals
        self.kinds, self.wear, self.points = kinds, wear, points

    def keep(self, faces):
        """The chosen triangles, without the vertices nobody uses any more."""
        tris = self.tris[faces]
        used, tris = np.unique(tris, return_inverse=True)
        return Soup(
            self.verts[used],
            tris.reshape(-1, 3),
            self.normals[faces],
            self.kinds[faces],
            self.wear[faces],
            {name: rows[used] for name, rows in self.points.items()},
        )

    def of_kind(self, *kinds):
        return self.keep(np.isin(self.kinds, kinds))

    def turned(self, away):
        """Reverses the triangles in the mask."""
        tris, normals = self.tris.copy(), self.normals.copy()
        tris[away] = tris[away][:, ::-1]
        normals[away] = -normals[away][:, ::-1]
        return Soup(self.verts, tris, normals, self.kinds, self.wear, self.points)

    def centres(self):
        return self.verts[self.tris].mean(axis=1)

    def facing(self):
        a, b, c = (self.verts[self.tris[:, k]] for k in range(3))
        flat = np.cross(b - a, c - a)
        return flat / np.maximum(np.linalg.norm(flat, axis=1, keepdims=True), 1e-12)


def flatten(item, world=True):
    """One object with its modifiers applied, in world space or its own."""
    mesh = item.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    mesh.calc_loop_triangles()

    def read(rows, field, width, kind=np.float32):
        out = np.empty(len(rows) * width, dtype=kind)
        rows.foreach_get(field, out)
        return out.reshape(len(rows), width) if width > 1 else out

    verts = read(mesh.vertices, "co", 3)
    tris = read(mesh.loop_triangles, "vertices", 3, np.int32)
    loops = read(mesh.loop_triangles, "loops", 3, np.int32)
    polygon = read(mesh.loop_triangles, "polygon_index", 1, np.int32)
    slots = read(mesh.polygons, "material_index", 1, np.int32)[polygon]
    normals = read(mesh.corner_normals, "vector", 3)[loops]
    points = {}
    for name, width in POINT_FIELDS.items():
        layer = mesh.attributes.get(name)
        field = {"tint": "color", "road": "value", "track": "value"}.get(name, "vector")
        points[name] = read(layer.data, field, width) if layer else np.zeros((len(verts), width), np.float32).squeeze()
    wear = mesh.attributes.get("wear")
    wear = read(wear.data, "value", 1)[polygon] if wear else np.zeros(len(tris), np.float32)
    kinds = np.array([m.name for m in mesh.materials])[slots]
    soup = Soup(verts, tris, normals, kinds, wear, points)
    return moved(soup, item.matrix_world) if world else soup


def pieces(soup):
    """A number per vertex that is the same for everything joined together."""
    label = np.arange(len(soup.verts))
    while True:
        low = label[soup.tris].min(axis=1)
        after = label.copy()
        np.minimum.at(after, soup.tris.ravel(), np.repeat(low, 3))
        if (after == label).all():
            return label
        label = after


def moved(soup, matrix):
    matrix = np.array(matrix)
    turn = np.linalg.inv(matrix[:3, :3]).T

    def aim(rows):
        rows = rows @ turn.T
        return (rows / np.maximum(np.linalg.norm(rows, axis=-1, keepdims=True), 1e-12)).astype(np.float32)

    verts = (soup.verts @ matrix[:3, :3].T + matrix[:3, 3]).astype(np.float32)
    points = {**soup.points, "hull": aim(soup.points["hull"])}
    return Soup(verts, soup.tris, aim(soup.normals), soup.kinds, soup.wear, points)


def merged(soups):
    if not soups:
        nothing = np.zeros(0, np.float32)
        points = {name: nothing.reshape((0, width) if width > 1 else 0) for name, width in POINT_FIELDS.items()}
        corners = np.zeros((0, 3), np.int32)
        return Soup(nothing.reshape(0, 3), corners, nothing.reshape(0, 3, 3), np.zeros(0, "<U1"), nothing, points)
    starts = np.cumsum([0] + [len(s.verts) for s in soups])
    return Soup(
        np.concatenate([s.verts for s in soups]),
        np.concatenate([s.tris + start for s, start in zip(soups, starts)]),
        np.concatenate([s.normals for s in soups]),
        np.concatenate([s.kinds for s in soups]),
        np.concatenate([s.wear for s in soups]),
        {name: np.concatenate([s.points[name] for s in soups]) for name in POINT_FIELDS},
    )


def inset(soup, share=0.3, lift=0.0015):
    """Every triangle on its own, a bit smaller and just above where it was: its corners are never buried in a neighbour."""

    def pulled(rows):
        corners = rows[soup.tris]
        return corners + (corners.mean(axis=1, keepdims=True) - corners) * share

    verts = pulled(soup.verts) + soup.facing()[:, None] * lift
    points = {name: pulled(rows).reshape(-1, *rows.shape[1:]) for name, rows in soup.points.items()}
    tris = np.arange(len(soup.tris) * 3, dtype=np.int32).reshape(-1, 3)
    return Soup(verts.reshape(-1, 3).astype(np.float32), tris, soup.normals, soup.kinds, soup.wear, points)


def light_probe(name, soup, collection):
    """An object nobody sees, not even light, that is baked in place of the pieces it lies on."""
    body = solid_object(name, inset(soup), collection)
    for ray in ("camera", "diffuse", "glossy", "transmission", "volume_scatter", "shadow"):
        setattr(body, f"visible_{ray}", False)
    return body


def solid_object(name, soup, collection):
    """A Blender object that shades exactly like the pieces the soup came from."""
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(soup.verts.tolist(), [], soup.tris.tolist())
    kinds, slots = np.unique(soup.kinds, return_inverse=True)
    for kind in kinds:
        mesh.materials.append(material(str(kind)))
    mesh.polygons.foreach_set("material_index", slots.astype(np.int32))
    mesh.polygons.foreach_set("use_smooth", np.ones(len(soup.tris), bool))
    types = {4: ("FLOAT_COLOR", "color"), 3: ("FLOAT_VECTOR", "vector"), 1: ("FLOAT", "value")}
    for field, width in POINT_FIELDS.items():
        layer = mesh.attributes.new(field, types[width][0], "POINT")
        layer.data.foreach_set(types[width][1], soup.points[field].ravel())
    mesh.attributes.new("wear", "FLOAT", "FACE").data.foreach_set("value", soup.wear)
    mesh.normals_split_custom_set(soup.normals.reshape(-1, 3).tolist())
    body = bpy.data.objects.new(name, mesh)
    collection.objects.link(body)
    return body
