import {
  type BufferGeometry,
  CircleGeometry,
  Float32BufferAttribute,
  BufferGeometry as Geometry,
  IcosahedronGeometry,
  Vector3,
} from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { lump, TAU } from "./shapes";

export interface TrunkShape {
  top: number;
  bottom: number;
  height: number;
  /** Extra radius at the very base, spread over the lowest third. */
  flare: number;
  /** Number of root buttresses in the flare. */
  roots: number;
  /** Turns the roots so a door or swing can sit between them. */
  rootTurn?: number;
}

const RIDGES = 9;

/** Trunk radius at a compass angle and height: bark ridges plus a rooted, flared base. */
export function trunkRadius(shape: TrunkShape, angle: number, y: number) {
  const t = Math.min(1, Math.max(0, y / shape.height));
  const ridge =
    0.045 * Math.sin(angle * RIDGES + 2.2 * Math.sin(t * 5 + angle * 2));
  const root = Math.max(
    0,
    Math.cos(shape.roots * (angle - (shape.rootTurn ?? 0))),
  );
  const flare = shape.flare * (1 - t) ** 5 * (0.35 + 0.65 * root ** 2);
  return (shape.bottom + (shape.top - shape.bottom) * t) * (1 + ridge) + flare;
}

/**
 * A ridged, flared trunk with baked shading: dark at the roots and in the bark grooves.
 * Built as a wrapped grid, so there is no seam down the side.
 */
export function barkTrunk(
  shape: TrunkShape,
  radial = 18,
  rings = 10,
): BufferGeometry {
  const positions: number[] = [];
  const colours: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= rings; j++) {
    const t = j / rings;
    // Rings bunch toward the base, where the flare bends most.
    const y = shape.height * t ** 1.6;
    for (let i = 0; i < radial; i++) {
      const angle = (i / radial) * TAU;
      const r = trunkRadius(shape, angle, y);
      positions.push(Math.cos(angle) * r, y, Math.sin(angle) * r);
      const groove =
        0.5 +
        0.5 * Math.sin(angle * RIDGES + 2.2 * Math.sin(t * 5 + angle * 2));
      const shade =
        (0.62 + 0.38 * Math.min(1, y / (shape.height * 0.3))) *
        (0.86 + 0.14 * groove);
      colours.push(shade, shade, shade);
    }
  }
  for (let j = 0; j < rings; j++) {
    for (let i = 0; i < radial; i++) {
      const a = j * radial + i;
      const b = j * radial + ((i + 1) % radial);
      const c = a + radial;
      const d = b + radial;
      index.push(a, c, b, b, c, d);
    }
  }
  const trunk = new Geometry();
  trunk.setAttribute("position", new Float32BufferAttribute(positions, 3));
  trunk.setAttribute("color", new Float32BufferAttribute(colours, 3));
  trunk.setIndex(index);
  trunk.computeVertexNormals();
  return trunk;
}

/** A flat cap for a trunk top that shows. */
export function trunkCap(shape: TrunkShape): BufferGeometry {
  return new CircleGeometry(shape.top * 1.02, 12)
    .rotateX(-Math.PI / 2)
    .translate(0, shape.height, 0);
}

/**
 * A leafy puff: big lumps with finer clumps on top, shaded darker underneath and lighter on top.
 * Normals stay half-spherical so the puff keeps its soft cotton-candy read.
 */
export function leafPuff(radius: number, detail: number): BufferGeometry {
  const puff = mergeVertices(
    new IcosahedronGeometry(radius, detail)
      .deleteAttribute("uv")
      .deleteAttribute("normal"),
  );
  lump(puff, 0.13 * radius, 3.2 / radius, false);
  lump(puff, 0.045 * radius, 8.5 / radius, true);
  shadePuff(puff);
  return puff;
}

const smooth = (a: number, b: number, x: number) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/** Softens normals toward the sphere and bakes an underside shade into vertex colours. */
export function shadePuff<T extends BufferGeometry>(puff: T): T {
  const position = puff.getAttribute("position");
  const normal = puff.getAttribute("normal");
  const colours = new Float32Array(position.count * 3);
  const out = new Vector3();
  const sphere = new Vector3();
  for (let i = 0; i < position.count; i++) {
    sphere.fromBufferAttribute(position, i).normalize();
    out.fromBufferAttribute(normal, i).add(sphere).normalize();
    normal.setXYZ(i, out.x, out.y, out.z);
    const shade = 0.68 + 0.4 * smooth(-0.75, 0.85, sphere.y);
    colours.set([shade, shade, shade * 1.04], i * 3);
  }
  puff.setAttribute("color", new Float32BufferAttribute(colours, 3));
  return puff;
}

/** A ring of a pine tier: radius and height at branch tips and in the notches between them. */
interface TierRing {
  tip: readonly [radius: number, y: number];
  notch: readonly [radius: number, y: number];
  shade: readonly [tip: number, notch: number];
}

const tierRings: readonly TierRing[] = [
  { tip: [0.38, 0.62], notch: [0.34, 0.64], shade: [0.97, 0.9] },
  { tip: [0.74, 0.28], notch: [0.64, 0.34], shade: [0.95, 0.8] },
  { tip: [1, 0], notch: [0.8, 0.17], shade: [1, 0.7] },
];

/**
 * One tier of a pine, filling the unit cone it replaces (radius 1 at y 0, tip at y 1): branch
 * ridges run down to drooping tips with notches between them, the tips lighter and the notches and
 * underside darker. Rings twist a little so the ridges look grown rather than turned.
 */
export function pineTier(branches = 9): BufferGeometry {
  const sides = branches * 2;
  const positions: number[] = [0, 1, 0];
  const shades: number[] = [1];
  tierRings.forEach(({ tip, notch, shade }, ring) => {
    for (let i = 0; i < sides; i++) {
      const [r, y] = i % 2 ? notch : tip;
      const a = ((i + ring * 0.35) / sides) * TAU;
      positions.push(Math.sin(a) * r, y, Math.cos(a) * r);
      shades.push(i % 2 ? shade[1] : shade[0]);
    }
  });
  // The underside: the rim again, so its normals stay apart from the top, closing in to the trunk.
  const rim = tierRings[tierRings.length - 1];
  for (let i = 0; i < sides; i++) {
    const [r, y] = i % 2 ? (rim?.notch ?? [0.8, 0.17]) : (rim?.tip ?? [1, 0]);
    const a = ((i + (tierRings.length - 1) * 0.35) / sides) * TAU;
    positions.push(Math.sin(a) * r, y, Math.cos(a) * r);
    shades.push(0.5);
  }
  positions.push(0, 0.2, 0);
  shades.push(0.42);

  const ringStart = (ring: number) => 1 + ring * sides;
  const index: number[] = [];
  for (let i = 0; i < sides; i++) {
    const next = (i + 1) % sides;
    index.push(0, ringStart(0) + i, ringStart(0) + next);
    for (let ring = 0; ring < tierRings.length - 1; ring++) {
      const a = ringStart(ring) + i;
      const b = ringStart(ring) + next;
      const c = ringStart(ring + 1) + i;
      const d = ringStart(ring + 1) + next;
      index.push(a, c, d, a, d, b);
    }
    const under = ringStart(tierRings.length);
    index.push(under + sides, under + next, under + i);
  }
  const tier = new Geometry();
  tier.setAttribute("position", new Float32BufferAttribute(positions, 3));
  tier.setAttribute(
    "color",
    new Float32BufferAttribute(
      shades.flatMap((k) => [k * 0.98, k, k * 0.98]),
      3,
    ),
  );
  tier.setIndex(index);
  tier.computeVertexNormals();
  return tier;
}
