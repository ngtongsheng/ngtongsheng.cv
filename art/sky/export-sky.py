"""Writes what the browser needs to draw the sky and the water to public/scene/sky/: files by kind and sky.json.

Usage: node art/run-blender.mjs art/sky/export-sky.py [--only falls] [--share clouds=120]

Renders the clouds on the GPU in about a minute; run one GPU job at a time. --only makes one kind and leaves the files of the
others as they are. Exits 1 when a kind passes its share or all files together pass the limit.
"""

import argparse
import gzip
import json
import os
import sys

import numpy as np

ART = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ART)

from export import Shelf
from kit.gltf import Writer, y_up
from sky import clouds, falls, water

OUT = os.path.join(ART, "..", "public", "scene", "sky")
MANIFEST = os.path.join(OUT, "sky.json")
# In kB, compressed.
SHARES = {"clouds": 120, "water": 60, "falls": 40}
FILES = {"clouds": ("clouds",), "water": ("water", "ripples"), "falls": ("falls",)}
LIMIT = 300


def arguments():
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", choices=SHARES)
    parser.add_argument("--share", action="append", default=[], metavar="KIND=KB", help="overrides a share")
    return parser.parse_args(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else [])


def make_clouds(shelf):
    """One row per shape: light from the left, light from the right, cover. Grey tiles side by side, because lossy AVIF
    bleeds between colour channels. The two lights are stored as square roots, for finer steps in the shade."""
    made = clouds.pictures()
    rows = [np.concatenate([np.sqrt(left), np.sqrt(right), cover], axis=1) for left, right, cover in made.values()]
    # Pictures start at the bottom row here, so the first shape goes on last.
    grey = np.concatenate(rows[::-1], axis=0)
    entry = shelf.image("clouds", "avif", np.repeat(grey[..., None], 3, axis=2), 60)
    return {"clouds": entry}, {"rows": {name: row for row, name in enumerate(made)}}


def make_water(shelf):
    """The surface as a mesh, with depth and flow in place of a colour, and the picture of its ripples."""
    points, tris, carried, touch, lantern = water.surface()
    depth, east, north = carried.T
    # The browser undoes this: depth from `low` over `span` metres, flow from -1 to 1, both in 8-bit steps to pack well.
    low, span = depth.min(), np.ptp(depth)
    fields = np.stack([(depth - low) / span, east * 0.5 + 0.5, 0.5 - north * 0.5], axis=1)
    out = Writer()
    mesh, unpack = out.mesh(
        y_up(points),
        [(tris, out.material("water"))],
        uv=np.stack([touch, np.zeros(len(touch))], axis=1),
        colours=np.round(fields * 255) / 255,
    )
    out.node("water", matrix=unpack, mesh=mesh)
    print(f"water: {len(points)} points, {len(tris)} triangles")
    files = {
        "water": shelf.put("water", "glb.gz", gzip.compress(out.bytes(), 9, mtime=0)),
        "ripples": shelf.image("ripples", "avif", water.ripples(), 90),
    }
    notes = {"depth": {"low": low, "span": span}, "lantern": dict(zip("xyz", y_up(np.array(lantern))))}
    return files, {name: {key: round(float(value), 4) for key, value in row.items()} for name, row in notes.items()}


def make_falls(shelf):
    """Both waterfalls as one mesh. The normal of a point is the way its water flows, not the way the sheet faces."""
    points, tris, along, fields, ways, ends = falls.falls()
    out = Writer()
    mesh, unpack = out.mesh(
        y_up(points),
        [(tris, out.material("falls"))],
        normals=y_up(ways),
        uv=along,
        colours=np.round(fields * 255) / 255,
    )
    out.node("falls", matrix=unpack, mesh=mesh)
    print(f"falls: {len(points)} points, {len(tris)} triangles")
    files = {"falls": shelf.put("falls", "glb.gz", gzip.compress(out.bytes(), 9, mtime=0))}
    notes = {}
    for name, end in ends.items():
        spots = {key: y_up(np.array(end[key])) for key in ("lip", "foot")}
        notes[name] = {key: {axis: round(float(value), 4) for axis, value in zip("xyz", spot)} for key, spot in spots.items()}
        notes[name]["half"] = end["half"]
    return files, notes


MAKERS = {"clouds": make_clouds, "water": make_water, "falls": make_falls}


def kept(kinds):
    """The files and notes of these kinds as the last run left them: {kind: ({name: (extension, content)}, notes)}."""
    if not kinds:
        return {}
    with open(MANIFEST, encoding="utf-8") as source:
        old, found = json.load(source), {}
    for kind in kinds:
        contents = {}
        for name in FILES[kind]:
            file = old["files"][name]["file"]
            with open(os.path.join(OUT, file), "rb") as source:
                contents[name] = (file.split(".", 2)[2], source.read())
        found[kind] = (contents, old[kind])
    return found


def main():
    options = arguments()
    shares = SHARES | {name: float(size) for name, size in (row.split("=") for row in options.share)}
    # Read before the shelf clears the folder.
    old = kept([kind for kind in MAKERS if options.only not in (None, kind)])
    shelf, files, more, over = Shelf(OUT), {}, {}, []
    for kind, make in MAKERS.items():
        if kind in old:
            contents, notes = old[kind]
            made = {name: shelf.put(name, *content) for name, content in contents.items()}
        else:
            made, notes = make(shelf)
        files |= made
        more[kind] = notes
        size = sum(entry["bytes"] for entry in made.values()) / 1000
        each = ", ".join(f"{name} {entry['bytes'] / 1000:.1f}" for name, entry in made.items())
        print(f"{kind}: {size:.1f} kB of {shares[kind]:g} kB ({each})")
        if size > shares[kind]:
            over.append(kind)
    total = sum(entry["bytes"] for entry in files.values())
    with open(MANIFEST, "w", encoding="utf-8", newline="\n") as out:
        json.dump({"bytes": total, "files": files, **more}, out, indent=2)
        out.write("\n")
    print(f"sky: {total / 1000:.1f} kB of {LIMIT} kB")
    if total > LIMIT * 1000:
        over.append("all files together")
    if over:
        sys.exit(f"Over the limit: {', '.join(over)}")


if __name__ == "__main__":
    main()
