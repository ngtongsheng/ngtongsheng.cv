/** Puts the baked light of one look on everything in the model that stands still. */
import {
  AdditiveBlending,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedInterleavedBuffer,
  InstancedMesh,
  InterleavedBufferAttribute,
  type IUniform,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  type Texture,
} from "three";
import { bakedMaterial, copiesMaterial } from "./baked-materials";
import type { Manifest } from "./load-scene";

export function nodeNamed(model: Object3D, name: string): Object3D {
  const found = model.getObjectByName(name);
  if (!found) throw new Error(`The model has no node ${name}`);
  return found;
}

export function meshNamed(model: Object3D, name: string): Mesh {
  const found = nodeNamed(model, name);
  if (!(found instanceof Mesh)) throw new Error(`${name} is not a mesh`);
  return found;
}

/** The light stored in a byte: the sRGB curve on top of light / (light + range). */
function decoded(byte: number, range: number): number {
  const value = byte / 255;
  const share = Math.min(
    value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
    254.5 / 255,
  );
  return (range * share) / (1 - share);
}

function colourPoints(mesh: Mesh, colours: Float32Array) {
  if (mesh.geometry.getAttribute("position").count * 3 !== colours.length)
    throw new Error(`Tints of ${mesh.name} do not fit its points`);
  mesh.geometry.setAttribute("color", new Float32BufferAttribute(colours, 3));
  mesh.material = new MeshBasicMaterial({
    vertexColors: true,
    side: DoubleSide,
  });
}

function colourCopies(
  mesh: InstancedMesh,
  colours: Float32Array,
  steps: Float32Array,
  still: boolean,
  time: IUniform<number>,
) {
  const geometry = mesh.geometry;
  geometry.setAttribute("plantTint", new InstancedBufferAttribute(colours, 3));
  const rows = new InstancedInterleavedBuffer(steps, 9);
  for (const [i, name] of ["stepsA", "stepsB", "stepsC"].entries())
    geometry.setAttribute(name, new InterleavedBufferAttribute(rows, 3, i * 3));
  mesh.material = copiesMaterial(time, {
    coloured: geometry.hasAttribute("color"),
    sway: still ? "still" : mesh.name === "leaves" ? "flutter" : "bend",
  });
}

export function glowMaterial(strength: number): MeshBasicMaterial {
  const material = new MeshBasicMaterial({
    vertexColors: true,
    side: DoubleSide,
  });
  material.color.setScalar(strength);
  return material;
}

export interface StaticParts {
  /** Mean colour of the lit clouds, which the chimney smoke borrows. */
  cloudLight: Color;
  /** Lamp glass of each kind, unscaled, so it can flicker. */
  glows: { material: MeshBasicMaterial; strength: number }[];
}

/** Works on the corner and on every other set: each brings only some of these parts. */
export function dressStaticParts(
  model: Object3D,
  { encoding, tints: table }: Pick<Manifest, "encoding" | "tints">,
  glowOf: Manifest["glows"],
  tints: Uint8Array,
  textures: { solid: Texture | null; ground: Texture | null },
  time: IUniform<number>,
): StaticParts {
  const { range } = encoding;
  const originals = new Set<Material>();
  const replace = (mesh: Mesh, material: Material) => {
    if (!Array.isArray(mesh.material)) originals.add(mesh.material);
    mesh.material = material;
  };
  // The awning's sway goes by place, so the solids of no other set catch it.
  const solid = model.getObjectByName("solid");
  if (textures.solid && solid instanceof Mesh)
    replace(solid, bakedMaterial(textures.solid, range, time, true));
  if (textures.ground)
    replace(
      meshNamed(model, "ground"),
      bakedMaterial(textures.ground, range, time),
    );

  const cloudLight = new Color();
  for (const entry of table) {
    const mesh = meshNamed(model, entry.node);
    if (!Array.isArray(mesh.material)) originals.add(mesh.material);
    const colours = Float32Array.from(
      tints.subarray(entry.offset, entry.offset + entry.count * 3),
      (byte) => decoded(byte, range),
    );
    if (entry.node === "clouds") {
      for (let i = 0; i < colours.length; i += 3) {
        cloudLight.r += colours[i] ?? 0;
        cloudLight.g += colours[i + 1] ?? 0;
        cloudLight.b += colours[i + 2] ?? 0;
      }
      cloudLight.multiplyScalar(1 / entry.count);
    }
    const { slotOffset, slots, slotTop } = entry;
    if (
      slotOffset === undefined ||
      slots === undefined ||
      slotTop === undefined
    ) {
      colourPoints(mesh, colours);
      continue;
    }
    if (!(mesh instanceof InstancedMesh) || mesh.count !== entry.count)
      throw new Error(`Tints of ${entry.node} do not fit its copies`);
    // Nine steps per copy, whatever the kind uses, so one shader reads them all.
    const steps = new Float32Array(entry.count * 9);
    for (let copy = 0; copy < entry.count; copy++)
      for (let slot = 0; slot < slots; slot++)
        steps[copy * 9 + slot] =
          ((tints[slotOffset + copy * slots + slot] ?? 0) / 255) * slotTop;
    colourCopies(mesh, colours, steps, entry.still === true, time);
  }

  const glows: StaticParts["glows"] = [];
  for (const kind of ["glow-lamp", "glow-string", "glow-room"] as const) {
    const lamps = model.getObjectByName(kind);
    if (!(lamps instanceof Mesh)) continue;
    const material = glowMaterial(glowOf[kind]);
    replace(lamps, material);
    glows.push({ material, strength: glowOf[kind] });
  }

  // Window panes add the reflected surroundings and nothing else.
  const panes = model.getObjectByName("glass");
  if (panes instanceof Mesh)
    replace(
      panes,
      new MeshStandardMaterial({
        color: 0x000000,
        roughness: 0.03,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        side: DoubleSide,
      }),
    );
  for (const material of originals) material.dispose();
  return { cloudLight, glows };
}
