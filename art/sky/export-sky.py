"""Writes what the browser needs to draw the sky and the water to public/scene/sky/: one file per kind and sky.json.

Usage: node art/run-blender.mjs art/sky/export-sky.py [--share clouds=120]

Renders the clouds on the GPU in about a minute; run one GPU job at a time. Exits 1 when a file passes its share or all
files together pass the limit.
"""

import argparse
import json
import os
import sys

import numpy as np

ART = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ART)

from export import Shelf
from sky import clouds

OUT = os.path.join(ART, "..", "public", "scene", "sky")
# In kB, compressed.
SHARES = {"clouds": 120}
LIMIT = 300


def arguments():
    parser = argparse.ArgumentParser()
    parser.add_argument("--share", action="append", default=[], metavar="FILE=KB", help="overrides a share")
    return parser.parse_args(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else [])


def cloud_sheet(shelf):
    """One row per shape: light from the left, light from the right, cover. Grey tiles side by side, because lossy AVIF
    bleeds between colour channels. The two lights are stored as square roots, for finer steps in the shade."""
    made = clouds.pictures()
    rows = [np.concatenate([np.sqrt(left), np.sqrt(right), cover], axis=1) for left, right, cover in made.values()]
    # Pictures start at the bottom row here, so the first shape goes on last.
    grey = np.concatenate(rows[::-1], axis=0)
    entry = shelf.image("clouds", "avif", np.repeat(grey[..., None], 3, axis=2), 60)
    return entry, {"rows": {name: row for row, name in enumerate(made)}}


SHEETS = {"clouds": cloud_sheet}


def main():
    shares = SHARES | {name: float(size) for name, size in (row.split("=") for row in arguments().share)}
    shelf, files, more, over = Shelf(OUT), {}, {}, []
    for name, build in SHEETS.items():
        files[name], more[name] = build(shelf)
        size = files[name]["bytes"] / 1000
        print(f"{name}: {size:.1f} kB of {shares[name]:g} kB")
        if size > shares[name]:
            over.append(name)
    total = sum(entry["bytes"] for entry in files.values())
    with open(os.path.join(OUT, "sky.json"), "w", encoding="utf-8", newline="\n") as out:
        json.dump({"bytes": total, "files": files, **more}, out, indent=2)
        out.write("\n")
    print(f"sky: {total / 1000:.1f} kB of {LIMIT} kB")
    if total > LIMIT * 1000:
        over.append("all files together")
    if over:
        sys.exit(f"Over the limit: {', '.join(over)}")


if __name__ == "__main__":
    main()
