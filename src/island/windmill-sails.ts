import {
  type BufferGeometry,
  Color,
  type ColorRepresentation,
  CylinderGeometry,
  Euler,
  Float32BufferAttribute,
  Group,
  Matrix4,
  Mesh,
  Quaternion,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { bevelBox } from "./bevel-box";
import type { Paint } from "./materials";
import { type Point, TAU } from "./shapes";

interface Part {
  geometry: BufferGeometry;
  at: Point;
  roll?: number;
  colour: ColorRepresentation;
}

/** Bakes positioned, coloured parts into one geometry, so a turning assembly is one draw call. */
function bake(parts: Part[]): BufferGeometry {
  const matrix = new Matrix4();
  const rotation = new Quaternion();
  const tint = new Color();
  const baked = parts.map(({ geometry, at, roll = 0, colour }) => {
    const plain = geometry.index ? geometry.toNonIndexed() : geometry;
    plain.deleteAttribute("uv");
    plain.applyMatrix4(
      matrix.compose(
        new Vector3(...at),
        rotation.setFromEuler(new Euler(0, 0, roll)),
        new Vector3(1, 1, 1),
      ),
    );
    tint.set(colour);
    const count = plain.getAttribute("position").count;
    plain.setAttribute(
      "color",
      new Float32BufferAttribute(
        Array.from({ length: count }, () => [tint.r, tint.g, tint.b]).flat(),
        3,
      ),
    );
    return plain;
  });
  const merged = mergeGeometries(baked);
  if (!merged) throw new Error("Windmill sail parts do not merge");
  return merged;
}

/** A point `along` the arm and `out` to its side, for the arm turned by `roll`. */
const onArm = (roll: number, out: number, along: number, z: number): Point => [
  Math.cos(roll) * out - Math.sin(roll) * along,
  Math.sin(roll) * out + Math.cos(roll) * along,
  z,
];

/**
 * Four lattice sails: a timber whip, an outer rail and cross bars over a cloth, alternating cloth
 * colours. Frames and cloths are baked into one mesh each; the group turns about its z axis.
 */
export function windmillSails(
  paint: Paint,
  cloths: readonly [ColorRepresentation, ColorRepresentation],
): Group {
  const timber = 0x7a5236;
  const frame: Part[] = [
    {
      geometry: new CylinderGeometry(0.17, 0.19, 0.22, 10).rotateX(Math.PI / 2),
      at: [0, 0, 0.02],
      colour: 0x5d4037,
    },
    {
      geometry: new CylinderGeometry(0.07, 0.07, 0.5, 8).rotateX(Math.PI / 2),
      at: [0, 0, -0.3],
      colour: 0x5d4037,
    },
  ];
  const cloth: Part[] = [];
  for (let i = 0; i < 4; i++) {
    const roll = (i / 4) * TAU;
    frame.push({
      geometry: bevelBox(0.09, 2.3, 0.08, 0.02),
      at: onArm(roll, 0, 1.2, 0.06),
      roll,
      colour: timber,
    });
    frame.push({
      geometry: bevelBox(0.04, 1.8, 0.04, 0.012),
      at: onArm(roll, 0.52, 1.3, 0.07),
      roll,
      colour: timber,
    });
    for (let k = 0; k < 8; k++)
      frame.push({
        geometry: bevelBox(0.5, 0.035, 0.035, 0.01),
        at: onArm(roll, 0.28, 0.45 + k * 0.245, 0.07),
        roll,
        colour: 0x8a5a3c,
      });
    cloth.push({
      geometry: bevelBox(0.44, 1.74, 0.014, 0.006),
      at: onArm(roll, 0.29, 1.3, 0.035),
      roll,
      colour: cloths[i % 2] ?? 0xffffff,
    });
  }
  const sails = new Group();
  for (const [parts, surface] of [
    [frame, paint.surface("wood", 0xffffff, { vertexColors: true })],
    [cloth, paint.surface("plaster", 0xffffff, { vertexColors: true })],
  ] as const) {
    const mesh = new Mesh(bake(parts), surface);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    sails.add(mesh);
  }
  return sails;
}
