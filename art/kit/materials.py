"""The shared surfaces from art/STYLE.md. Colour always comes from the mesh ("tint"), so few materials cover the scene."""

import bpy


class Wiring:
    """Short names for the node calls the recipes below repeat."""

    def __init__(self, name):
        self.material = bpy.data.materials.new(name)
        self.material.use_nodes = True
        self.tree = self.material.node_tree
        self.tree.nodes.clear()
        self.out = self.node("ShaderNodeOutputMaterial")

    def node(self, kind, inputs=None, **settings):
        made = self.tree.nodes.new(kind)
        for key, value in settings.items():
            setattr(made, key, value)
        for key, value in (inputs or {}).items():
            if isinstance(value, bpy.types.NodeSocket):
                self.tree.links.new(value, made.inputs[key])
            else:
                made.inputs[key].default_value = value
        return made

    def attribute(self, name, output="Color"):
        return self.node("ShaderNodeAttribute", attribute_name=name).outputs[output]

    def noise(self, vector, scale, detail=3.0, stretch=None):
        if stretch:
            vector = self.node("ShaderNodeVectorMath", {0: vector, 1: stretch}, operation="MULTIPLY").outputs[0]
        return self.node("ShaderNodeTexNoise", {"Vector": vector, "Scale": scale, "Detail": detail}).outputs["Fac"]

    def ramp(self, value, low, high, start=0.0, end=1.0):
        return self.node(
            "ShaderNodeMapRange", {"Value": value, "From Min": low, "From Max": high, "To Min": start, "To Max": end}
        ).outputs[0]

    def math(self, operation, a, b):
        return self.node("ShaderNodeMath", {0: a, 1: b}, operation=operation).outputs[0]

    def gain(self, colour, value):
        return self.node("ShaderNodeVectorMath", {0: colour, "Scale": value}, operation="SCALE").outputs[0]

    def blend(self, factor, a, b):
        return self.node("ShaderNodeMix", {0: factor, 6: a, 7: b}, data_type="RGBA").outputs[2]

    def bump(self, height, distance, strength=1.0, normal=None):
        inputs = {"Height": height, "Distance": distance, "Strength": strength}
        if normal:
            inputs["Normal"] = normal
        return self.node("ShaderNodeBump", inputs).outputs[0]

    def principled(self, **inputs):
        names = {
            "colour": "Base Color",
            "rough": "Roughness",
            "metal": "Metallic",
            "normal": "Normal",
            "coat": "Coat Weight",
            "coat_rough": "Coat Roughness",
            "sheen": "Sheen Weight",
            "sheen_rough": "Sheen Roughness",
            "soft": "Subsurface Weight",
            "soft_radius": "Subsurface Radius",
            "soft_scale": "Subsurface Scale",
        }
        return self.node("ShaderNodeBsdfPrincipled", {names[k]: v for k, v in inputs.items()}).outputs[0]

    def surface(self, shader):
        self.tree.links.new(shader, self.out.inputs["Surface"])


def _wood(w, tint, grain, wear):
    lines = w.noise(grain, 3.0, 5.0, (1.0, 14.0, 14.0))
    broad = w.noise(grain, 1.4, 2.0, (0.6, 3.0, 3.0))
    shade = w.math("MULTIPLY", w.ramp(lines, 0.3, 0.7, 0.68, 1.12), w.ramp(broad, 0.3, 0.7, 0.85, 1.12))
    colour = w.gain(tint, shade)
    chipped = w.math("MULTIPLY", wear, w.ramp(w.noise(grain, 7.0), 0.38, 0.6, 0.0, 0.55))
    colour = w.blend(chipped, colour, w.gain(colour, 1.9))
    w.surface(w.principled(colour=colour, rough=w.ramp(lines, 0.3, 0.7, 0.8, 0.56), normal=w.bump(lines, 0.012, 0.55)))


def _plaster(w, tint, grain, wear):
    broad = w.noise(grain, 0.9, 3.0)
    fine = w.noise(grain, 16.0, 6.0)
    trowel = w.noise(grain, 3.2, 2.0, (1.0, 2.2, 1.0))
    shade = w.math("MULTIPLY", w.ramp(broad, 0.3, 0.7, 0.86, 1.05), w.ramp(fine, 0.25, 0.75, 0.95, 1.04))
    lumps = w.bump(trowel, 0.05, 0.5)
    w.surface(w.principled(colour=w.gain(tint, shade), rough=0.9, normal=w.bump(fine, 0.012, 0.5, lumps)))


def _stone(w, tint, grain, wear):
    broad = w.noise(grain, 3.0, 4.0)
    fine = w.noise(grain, 22.0, 5.0)
    shade = w.math("MULTIPLY", w.ramp(broad, 0.3, 0.7, 0.78, 1.14), w.ramp(fine, 0.3, 0.7, 0.92, 1.06))
    colour = w.gain(tint, shade)
    colour = w.blend(w.math("MULTIPLY", wear, 0.35), colour, w.gain(colour, 1.5))
    w.surface(w.principled(colour=colour, rough=0.88, normal=w.bump(fine, 0.01, 0.6, w.bump(broad, 0.04, 0.5))))


def _tile(w, tint, grain, wear):
    pool = w.noise(grain, 5.0, 3.0)
    speck = w.noise(grain, 40.0, 2.0)
    shade = w.math("MULTIPLY", w.ramp(pool, 0.3, 0.7, 0.76, 1.12), w.ramp(speck, 0.62, 0.72, 1.0, 0.8))
    w.surface(
        w.principled(
            colour=w.gain(tint, shade),
            rough=w.ramp(pool, 0.3, 0.7, 0.5, 0.3),
            coat=0.35,
            coat_rough=0.18,
            normal=w.bump(pool, 0.02, 0.4),
        )
    )


def _ceramic(w, tint, grain, wear):
    speck = w.noise(grain, 26.0, 1.0)
    pool = w.noise(grain, 2.0, 2.0)
    shade = w.math("MULTIPLY", w.ramp(speck, 0.7, 0.76, 1.0, 0.62), w.ramp(pool, 0.3, 0.7, 0.92, 1.03))
    w.surface(
        w.principled(colour=w.gain(tint, shade), rough=0.3, coat=0.6, coat_rough=0.08, normal=w.bump(pool, 0.03, 0.3))
    )


def _paint(w, tint, grain, wear):
    haze = w.noise(grain, 4.0, 4.0)
    w.surface(
        w.principled(colour=w.gain(tint, w.ramp(haze, 0.3, 0.7, 0.93, 1.04)), rough=0.32, coat=1.0, coat_rough=0.06)
    )


def _satin(w, tint, grain, wear):
    haze = w.noise(grain, 6.0, 4.0)
    w.surface(w.principled(colour=w.gain(tint, w.ramp(haze, 0.3, 0.7, 0.88, 1.06)), rough=0.5))


def _metal(w, tint, grain, wear):
    haze = w.noise(grain, 9.0, 4.0)
    w.surface(w.principled(colour=tint, metal=1.0, rough=w.ramp(haze, 0.3, 0.7, 0.18, 0.42)))


def _fabric(w, tint, grain, wear):
    warp = w.noise(grain, 30.0, 1.0, (1.0, 9.0, 1.0))
    weft = w.noise(grain, 30.0, 1.0, (9.0, 1.0, 1.0))
    weave = w.math("ADD", warp, weft)
    fade = w.noise(grain, 2.0, 3.0)
    colour = w.gain(tint, w.math("MULTIPLY", w.ramp(weave, 0.7, 1.3, 0.86, 1.08), w.ramp(fade, 0.3, 0.7, 0.88, 1.06)))
    body = w.principled(colour=colour, rough=0.92, sheen=0.25, sheen_rough=0.5, normal=w.bump(weave, 0.004, 0.6))
    through = w.node("ShaderNodeBsdfTranslucent", {"Color": colour}).outputs[0]
    w.surface(w.node("ShaderNodeMixShader", {0: 0.18, 1: body, 2: through}).outputs[0])


def _skin(w, tint, grain, wear):
    w.surface(
        w.principled(colour=tint, rough=0.55, soft=0.25, soft_radius=(1.0, 0.35, 0.2), soft_scale=0.03, sheen=0.08)
    )


def _fur(w, tint, grain, wear):
    strands = w.noise(grain, 26.0, 3.0, (1.0, 5.0, 5.0))
    colour = w.gain(tint, w.ramp(strands, 0.3, 0.7, 0.84, 1.1))
    w.surface(w.principled(colour=colour, rough=0.85, sheen=0.5, sheen_rough=0.4, normal=w.bump(strands, 0.006, 0.6)))


def _gloss(w, tint, grain, wear):
    w.surface(w.principled(colour=tint, rough=0.12, coat=1.0, coat_rough=0.03))


def _leaf(w, tint, grain, wear):
    hull = w.attribute("hull", "Vector")
    normal = w.node(
        "ShaderNodeVectorTransform", {0: hull}, vector_type="NORMAL", convert_from="OBJECT", convert_to="WORLD"
    )
    facing = w.node("ShaderNodeNewGeometry").outputs["Normal"]
    soft = w.node("ShaderNodeMix", {0: 0.08, 4: normal.outputs[0], 5: facing}, data_type="VECTOR").outputs[1]
    soft = w.node("ShaderNodeVectorMath", {0: soft}, operation="NORMALIZE").outputs[0]
    body = w.node("ShaderNodeBsdfDiffuse", {"Color": tint, "Normal": soft}).outputs[0]
    through = w.node("ShaderNodeBsdfTranslucent", {"Color": w.gain(tint, 1.4), "Normal": facing}).outputs[0]
    w.surface(w.node("ShaderNodeMixShader", {0: 0.28, 1: body, 2: through}).outputs[0])


def _ground(w, tint, grain, wear):
    """Tint alpha is unused; "wear" is unused. The road mask lives in its own attribute so the edge can be broken up."""
    place = w.node("ShaderNodeNewGeometry").outputs["Position"]
    road = w.attribute("road", "Fac")
    ragged = w.math("ADD", road, w.ramp(w.noise(place, 2.6, 5.0), 0.25, 0.75, -0.3, 0.3))
    mask = w.ramp(ragged, 0.42, 0.62)
    fine = w.noise(place, 24.0, 6.0)
    broad = w.noise(place, 0.8, 3.0)
    # Streaks that run away from the front camera look like the short grass between the modelled blades.
    streaks = w.noise(place, 1.0, 3.0, (52.0, 15.0, 15.0))
    lawn = w.gain(tint, w.math("MULTIPLY", w.ramp(broad, 0.3, 0.7, 0.8, 1.15), w.ramp(streaks, 0.32, 0.68, 0.55, 1.4)))
    tracks = w.attribute("track", "Fac")
    sand = w.blend(w.ramp(broad, 0.3, 0.7), (0.62, 0.43, 0.25, 1), (0.74, 0.55, 0.34, 1))
    sand = w.blend(w.math("MULTIPLY", tracks, 0.5), sand, (0.43, 0.28, 0.16, 1))
    sand = w.gain(sand, w.ramp(fine, 0.25, 0.75, 0.86, 1.1))
    grit = w.node("ShaderNodeTexVoronoi", {"Vector": place, "Scale": 9.0}).outputs["Distance"]
    height = w.math("ADD", w.ramp(grit, 0.0, 0.35, 1.0, 0.0), fine)
    w.surface(w.principled(colour=w.blend(mask, lawn, sand), rough=0.95, normal=w.bump(height, 0.014, 0.55)))


def _glass(w, tint, grain, wear):
    clear = w.node("ShaderNodeBsdfTransparent", {"Color": (0.93, 0.97, 0.95, 1)}).outputs[0]
    shine = w.node("ShaderNodeBsdfGlossy", {"Roughness": 0.03}).outputs[0]
    edge = w.node("ShaderNodeFresnel", {"IOR": 1.45}).outputs[0]
    w.surface(w.node("ShaderNodeMixShader", {0: edge, 1: clear, 2: shine}).outputs[0])


def _cloud(w, tint, grain, wear):
    body = w.node("ShaderNodeBsdfDiffuse", {"Color": tint}).outputs[0]
    through = w.node("ShaderNodeBsdfTranslucent", {"Color": tint}).outputs[0]
    w.surface(w.node("ShaderNodeMixShader", {0: 0.45, 1: body, 2: through}).outputs[0])


def _glow(w, tint, grain, wear):
    """Lets shadow rays pass, so the lamp inside the glass can light the street."""
    shine = w.node("ShaderNodeEmission", {"Color": tint, "Strength": 1.0}, name="glow").outputs[0]
    clear = w.node("ShaderNodeBsdfTransparent").outputs[0]
    shadow = w.node("ShaderNodeLightPath").outputs["Is Shadow Ray"]
    w.surface(w.node("ShaderNodeMixShader", {0: shadow, 1: shine, 2: clear}).outputs[0])


_RECIPES = {
    "wood": _wood,
    "plaster": _plaster,
    "stone": _stone,
    "tile": _tile,
    "ceramic": _ceramic,
    "paint": _paint,
    "satin": _satin,
    "metal": _metal,
    "fabric": _fabric,
    "skin": _skin,
    "fur": _fur,
    "gloss": _gloss,
    "leaf": _leaf,
    "ground": _ground,
    "glass": _glass,
    "cloud": _cloud,
    # One recipe, four materials, so each look can set their brightness apart.
    "glow-lamp": _glow,
    "glow-string": _glow,
    "glow-room": _glow,
    "glow-headlight": _glow,
}


def material(kind):
    """The surface of that name, also when it came with an opened file."""
    if found := bpy.data.materials.get(kind):
        return found
    w = Wiring(kind)
    _RECIPES[kind](w, w.attribute("tint"), w.attribute("grain", "Vector"), w.attribute("wear", "Fac"))
    return w.material


def set_glow(kind, strength):
    material(kind).node_tree.nodes["glow"].inputs["Strength"].default_value = strength
