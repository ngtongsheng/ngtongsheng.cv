"""A small glTF writer and reader: 16-bit positions, instanced plants and unlit surfaces, all read by three.js as is."""

import json
import struct

import numpy as np

FLOAT, SHORT, USHORT, BYTE, UINT = 5126, 5122, 5123, 5120, 5125
TYPES = {FLOAT: np.float32, SHORT: np.int16, USHORT: np.uint16, BYTE: np.int8, UINT: np.uint32}
WIDTHS = {1: "SCALAR", 2: "VEC2", 3: "VEC3", 4: "VEC4"}


def y_up(rows):
    """Blender's Z up to three's Y up."""
    return np.stack([rows[..., 0], rows[..., 2], -rows[..., 1]], axis=-1)


TURN = np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1]], np.float64)


def y_up_matrix(matrix):
    return TURN @ matrix @ TURN.T


def split(matrix):
    """Position, rotation (x, y, z, w) and scale of a matrix without shear."""
    scale = np.linalg.norm(matrix[:3, :3], axis=0)
    m = matrix[:3, :3] / scale
    q = np.empty(4)
    if np.trace(m) > 0:
        w = np.sqrt(1 + np.trace(m)) * 2
        q[:] = (m[2, 1] - m[1, 2]) / w, (m[0, 2] - m[2, 0]) / w, (m[1, 0] - m[0, 1]) / w, w / 4
    else:
        i = int(np.argmax(np.diag(m)))
        j, k = (i + 1) % 3, (i + 2) % 3
        s = np.sqrt(max(1 + m[i, i] - m[j, j] - m[k, k], 1e-12)) * 2
        q[i], q[j], q[k] = s / 4, (m[j, i] + m[i, j]) / s, (m[k, i] + m[i, k]) / s
        q[3] = (m[k, j] - m[j, k]) / s
    return matrix[:3, 3], q / np.linalg.norm(q), scale


def snapped(share, step):
    """0..1 as 16-bit numbers on a coarser grid: the unused low bits would only cost download size."""
    return np.minimum(np.round(share * 65535 / step) * step, 65535)


class Writer:
    def __init__(self):
        self.blob = bytearray()
        self.doc = {
            "asset": {"version": "2.0", "generator": "art/export.py"},
            "extensionsUsed": ["KHR_mesh_quantization", "EXT_mesh_gpu_instancing", "KHR_materials_unlit"],
            "extensionsRequired": ["KHR_mesh_quantization"],
            "scene": 0,
            "scenes": [{"nodes": []}],
            "nodes": [],
            "meshes": [],
            "materials": [],
            "accessors": [],
            "bufferViews": [],
        }

    def accessor(self, rows, kind, normalized=False, target=None, bounds=False):
        rows = np.ascontiguousarray(rows, TYPES[kind])
        rows = rows.reshape(len(rows), -1)
        size = rows.dtype.itemsize * rows.shape[1]
        padding = 0 if target == 34963 else -size % 4
        raw = np.zeros((len(rows), size + padding), np.uint8)
        raw[:, :size] = rows.view(np.uint8).reshape(len(rows), size)
        while len(self.blob) % 4:
            self.blob.append(0)
        view = {"buffer": 0, "byteOffset": len(self.blob), "byteLength": raw.size}
        if target:
            view["target"] = target
        if padding:
            view["byteStride"] = size + padding
        self.blob += raw.tobytes()
        self.doc["bufferViews"].append(view)
        made = {
            "bufferView": len(self.doc["bufferViews"]) - 1,
            "componentType": kind,
            "count": len(rows),
            "type": WIDTHS[rows.shape[1]],
        }
        if normalized:
            made["normalized"] = True
        if bounds:
            made["min"], made["max"] = rows.min(axis=0).tolist(), rows.max(axis=0).tolist()
        self.doc["accessors"].append(made)
        return len(self.doc["accessors"]) - 1

    def material(self, name, **settings):
        self.doc["materials"].append({"name": name, **settings})
        return len(self.doc["materials"]) - 1

    def node(self, name, parent=None, matrix=None, **fields):
        made = {"name": name, **fields}
        if matrix is not None:
            place, turn, scale = split(matrix)
            made.update(translation=place.tolist(), rotation=turn.tolist(), scale=scale.tolist())
        self.doc["nodes"].append(made)
        index = len(self.doc["nodes"]) - 1
        home = (
            self.doc["scenes"][0]["nodes"] if parent is None else self.doc["nodes"][parent].setdefault("children", [])
        )
        home.append(index)
        return index

    def mesh(self, verts, parts, normals=None, uv=None, colours=None, slots=None):
        """`parts` is [(triangles, material)] over shared vertices, already Y up. Returns the mesh and the matrix that
        undoes its 16-bit positions."""
        low, span = verts.min(axis=0), np.ptp(verts, axis=0).max()
        fields = {
            "POSITION": self.accessor(
                snapped((verts - low) / span, max(1, int(65535 * 0.0008 / span))), USHORT, True, 34962, bounds=True
            ),
        }
        if normals is not None:
            fields["NORMAL"] = self.accessor(np.round(normals * 127), BYTE, True, 34962)
        if uv is not None:
            fields["TEXCOORD_0"] = self.accessor(snapped(np.clip(uv, 0, 1), 4), USHORT, True, 34962)
        if colours is not None:
            solid = np.concatenate([colours, np.ones((len(colours), 1))], axis=1)
            fields["COLOR_0"] = self.accessor(np.round(np.clip(solid, 0, 1) * 65535), USHORT, True, 34962)
        if slots is not None:
            fields["_SLOT"] = self.accessor(slots, FLOAT, target=34962)
        kind = USHORT if len(verts) < 65535 else UINT
        self.doc["meshes"].append(
            {
                "primitives": [
                    {
                        "attributes": fields,
                        "indices": self.accessor(tris.ravel(), kind, target=34963),
                        "material": material,
                    }
                    for tris, material in parts
                ]
            }
        )
        unpack = np.diag([span, span, span, 1.0])
        unpack[:3, 3] = low
        return len(self.doc["meshes"]) - 1, unpack

    def instances(self, frames, fine=False):
        """The instancing extension for a node, from Y-up matrices. `fine` turns a tall copy without shifting its top."""
        kind, steps = (SHORT, 32767) if fine else (BYTE, 127)
        rows = [split(frame) for frame in frames]
        place, turn, scale = (np.array([row[k] for row in rows]) for k in range(3))
        return {
            "EXT_mesh_gpu_instancing": {
                "attributes": {
                    "TRANSLATION": self.accessor(np.round(place * 512) / 512, FLOAT),
                    "ROTATION": self.accessor(np.round(turn * steps), kind, True),
                    "SCALE": self.accessor(np.round(scale * 512) / 512, FLOAT),
                }
            }
        }

    def bytes(self):
        while len(self.blob) % 4:
            self.blob.append(0)
        self.doc["buffers"] = [{"byteLength": len(self.blob)}]
        text = json.dumps(self.doc, separators=(",", ":")).encode()
        text += b" " * (-len(text) % 4)
        head = struct.pack("<III", 0x46546C67, 2, 28 + len(text) + len(self.blob))
        return (
            head
            + struct.pack("<II", len(text), 0x4E4F534A)
            + text
            + struct.pack("<II", len(self.blob), 0x004E4942)
            + bytes(self.blob)
        )


class Reader:
    def __init__(self, raw):
        size = struct.unpack_from("<I", raw, 12)[0]
        self.doc = json.loads(raw[20 : 20 + size])
        self.blob = raw[28 + size :]

    def rows(self, index):
        """An accessor as floats (integers stay integers unless they are normalized)."""
        made = self.doc["accessors"][index]
        view = self.doc["bufferViews"][made["bufferView"]]
        kind = np.dtype(TYPES[made["componentType"]])
        width = {name: size for size, name in WIDTHS.items()}[made["type"]]
        stride = view.get("byteStride", kind.itemsize * width)
        raw = np.frombuffer(self.blob, np.uint8, made["count"] * stride, view["byteOffset"])
        raw = raw.reshape(made["count"], stride)[:, : kind.itemsize * width]
        rows = np.ascontiguousarray(raw).view(kind).reshape(made["count"], width)
        return rows / np.float32(np.iinfo(kind).max) if made.get("normalized") else rows

    def matrix(self, node):
        x, y, z, w = node.get("rotation", (0, 0, 0, 1))
        turn = np.array(
            [
                [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
            ]
        )
        made = np.eye(4)
        made[:3, :3] = turn * np.array(node.get("scale", (1, 1, 1)))
        made[:3, 3] = node.get("translation", (0, 0, 0))
        return made

    def frames(self, extension):
        fields = {name: self.rows(index) for name, index in extension["attributes"].items()}
        return np.array(
            [
                self.matrix({"translation": t, "rotation": r / np.linalg.norm(r), "scale": s})
                for t, r, s in zip(fields["TRANSLATION"], fields["ROTATION"], fields["SCALE"])
            ]
        )
