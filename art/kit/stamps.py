"""Tells whether a bake still fits the scripts and the staged scene it was made from.

Blender returns faces in another order each time it models, so a look fits only the one staged scene it was baked in. A set
is therefore staged once, saved, and every look is baked from that file. `stage.json` names what the stage was made from;
each look carries the digest of that note and of its own rig. art/bake.py and art/export.py use a look only when both fit.
"""

import ast
import hashlib
import json
import os
import sys

import numpy as np

ART = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# A row of these tables counts for one look or one set. It goes into the stamps by its value, so a change to it leaves the
# other looks and sets alone.
TABLES = {"LOOKS", "SIZES"}


def digest(content):
    return hashlib.sha256(content if isinstance(content, bytes) else content.encode()).hexdigest()[:16]


def _is_table(part):
    return isinstance(part, ast.Assign) and any(getattr(target, "id", None) in TABLES for target in part.targets)


def _script(path):
    """What a script does: comments, docstrings and line breaks do not count."""
    with open(path, encoding="utf-8") as source:
        tree = ast.parse(source.read())
    for part in ast.walk(tree):
        if isinstance(part, ast.Module | ast.ClassDef | ast.FunctionDef) and ast.get_docstring(part) is not None:
            del part.body[0]
    tree.body = [part for part in tree.body if not _is_table(part)]
    return digest(ast.dump(tree))


def scripts(main):
    """The digests of every script in art/ that is loaded now, and of `main`, the one Blender runs."""
    loaded = [main, *(getattr(module, "__file__", None) or "" for module in list(sys.modules.values()))]
    paths = {os.path.relpath(path, ART).replace(os.sep, "/") for path in loaded if path.startswith(ART + os.sep)}
    return {path: _script(os.path.join(ART, path)) for path in sorted(paths)}


def replace_whole(path, write):
    """Lets `write` make a file under another name first, so a killed run leaves the old one or none, never a half."""
    draft = os.path.join(os.path.dirname(path), f"draft-{os.path.basename(path)}")
    write(draft)
    os.replace(draft, path)


class Bakes:
    """The folder with the staged scene of one set and the looks baked from it."""

    def __init__(self, folder):
        self.folder = folder
        self.note, self.scene, self.state = (self.path(f"stage.{ending}") for ending in ("json", "blend", "pickle"))
        self.shared = self.path("shared.npz")

    def path(self, name):
        return os.path.join(self.folder, name)

    def look(self, look):
        return self.path(f"{look}.npz")

    def _read_note(self):
        with open(self.note, "rb") as source:
            return source.read()

    def settings(self):
        return json.loads(self._read_note())["settings"]

    def open_stage(self):
        """Call before the first file of a new stage is written: from here on the old one counts for nothing."""
        os.makedirs(self.folder, exist_ok=True)
        if os.path.exists(self.note):
            os.remove(self.note)

    def close_stage(self, settings, made_by):
        with open(self.shared, "rb") as source:
            note = {"settings": settings, "shared": digest(source.read()), "scripts": made_by}
        text = json.dumps(note, indent=2)

        def write(path):
            with open(path, "w", encoding="utf-8", newline="\n") as out:
                out.write(text)

        replace_whole(self.note, write)

    def stage_misfit(self, settings=None):
        """Why the stage is of no use any more, or None. `settings` are those asked for; without them any will do."""
        if not os.path.exists(self.note):
            return "it was never finished"
        note = json.loads(self._read_note())
        if settings is not None and note["settings"] != settings:
            return "it has other settings"
        for path, known in note["scripts"].items():
            full = os.path.join(ART, path)
            if not os.path.exists(full) or _script(full) != known:
                return f"art/{path} has changed"
        with open(self.shared, "rb") as source:
            return None if digest(source.read()) == note["shared"] else "shared.npz is not its own"

    def has_scene(self):
        return os.path.exists(self.scene) and os.path.exists(self.state)

    def stamp(self, rig):
        return f"{digest(self._read_note())} {digest(json.dumps(rig))}"

    def save_look(self, look, stamp, baked):
        replace_whole(self.look(look), lambda path: np.savez(path, stamp=stamp, **baked))

    def look_fits(self, look, rig):
        """Only true for a stage that fits."""
        if not os.path.exists(self.look(look)):
            return False
        with np.load(self.look(look)) as baked:
            return "stamp" in baked.files and str(baked["stamp"]) == self.stamp(rig)
