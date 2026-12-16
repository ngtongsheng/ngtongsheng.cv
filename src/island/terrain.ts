import {
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  MeshBasicMaterial,
  PlaneGeometry,
  RepeatWrapping,
} from "three";
import type { Paint } from "./materials";
import { fbm, valueNoise } from "./noise";
import type { Scatter } from "./scatter";
import {
  type Animation,
  createRandom,
  heightTint,
  lump,
  place,
  type Random,
  TAU,
} from "./shapes";

/** Island radius, road centre radius and half the road width, in world units. */
export const RIM = 17;
const ROAD = 11.5;
export const HALF_ROAD = 1.1;
export const WATER = 0.14;

/** Compass angle of each neighbourhood around the island. */
export const AREA = {
  village: Math.PI / 2,
  lake: Math.PI / 6,
  garden: -Math.PI / 6,
  highland: -Math.PI / 2,
  forest: (-5 * Math.PI) / 6,
  meadow: (5 * Math.PI) / 6,
} as const;

export const LAKE = {
  x: Math.cos(AREA.lake) * 13.6,
  z: Math.sin(AREA.lake) * 13.6,
};

export const smooth = (a: number, b: number, x: number) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** 1 at the given compass angle, fading to 0 away from it. */
export const near = (angle: number, centre: number, width = 0.62) =>
  Math.exp(
    -(
      (Math.atan2(Math.sin(angle - centre), Math.cos(angle - centre)) /
        width) **
      2
    ),
  );

const wave = (x: number, z: number) =>
  0.55 * Math.sin(x * 0.55 + 1.1) * Math.cos(z * 0.48 - 0.4) +
  0.28 * Math.sin(x * 1.35 + z * 0.9) +
  0.12 * Math.sin(x * 3.1 - z * 2.7);

/** Road centre radius at an angle: a gentle wave, three bends around the island. */
export const roadRadius = (angle: number) =>
  ROAD + 0.3 * Math.sin(3 * angle + 0.8);

export const roadHeight = (angle: number) =>
  0.55 +
  3 * near(angle, AREA.highland, 0.85) -
  0.12 * near(angle, AREA.lake, 0.6) +
  0.55 * near(angle, AREA.forest, 0.5) +
  0.12 * Math.sin(angle * 5);

export function groundAt(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const a = Math.atan2(z, x);
  const w = wave(x, z);
  let h = 0.55 + 0.42 * w;
  h += near(a, AREA.forest) * (1 + 1.2 * w);
  const high = near(a, AREA.highland, 0.8);
  h += high * 4.6;
  h = mix(h, Math.round(h / 1.15) * 1.15, smooth(0.3, 0.7, high));
  h = mix(h, 0.6 + 0.04 * w, Math.min(1, near(a, AREA.village, 0.55) * 1.5));
  h = mix(h, 0.5, Math.min(1, near(a, AREA.garden, 0.5) * 1.2));
  h = mix(h, 0.62 + 0.18 * w, near(a, AREA.meadow, 0.5));
  h = mix(h, -0.5, 1 - smooth(1.8, 3.2, Math.hypot(x - LAKE.x, z - LAKE.z)));
  h += 3 * (1 - smooth(0, 5.6, r));
  h = mix(
    h,
    roadHeight(a) - 0.02,
    1 - smooth(1.35, 2.9, Math.abs(r - roadRadius(a))),
  );
  return mix(h, -0.25, smooth(0.9, 1, r / RIM));
}

const areaColours = (
  [
    [AREA.village, 0xe8cfa4],
    [AREA.lake, 0xa8dc8e],
    [AREA.garden, 0x9dc46a],
    [AREA.highland, 0xc4a47c],
    [AREA.forest, 0x4f9a6b],
    [AREA.meadow, 0x98d96c],
  ] as const
).map(([angle, hex]) => [angle, new Color(hex)] as const);
const rockTop = new Color(0xa791b6);
const sand = new Color(0xf2dea9);
const hilltop = new Color(0xb7e38b);

function paintGround(
  x: number,
  z: number,
  h: number,
  target: Color,
  shade: Color,
) {
  const r = Math.hypot(x, z);
  const a = Math.atan2(z, x);
  let total = 0;
  target.setRGB(0, 0, 0);
  for (const [centre, colour] of areaColours) {
    const weight = near(a, centre, 0.42);
    total += weight;
    target.add(shade.copy(colour).multiplyScalar(weight));
  }
  target.multiplyScalar(1 / total);
  target.lerp(rockTop, smooth(3.6, 5.4, h));
  target.lerp(hilltop, 1 - smooth(4, 7, r));
  target.lerp(sand, 1 - smooth(2.9, 3.9, Math.hypot(x - LAKE.x, z - LAKE.z)));
}

const roadSand = new Color(0xeed8a8);
const mossy = new Color(0x8fcf6a);

/** Soft per-vertex paint: area colours, a sandy fringe along the road and drifting grass patches. */
function paintVertex(
  x: number,
  z: number,
  h: number,
  target: Color,
  shade: Color,
) {
  paintGround(x, z, h, target, shade);
  const fringe =
    1 -
    smooth(
      HALF_ROAD + 0.05,
      HALF_ROAD + 1.1,
      Math.abs(Math.hypot(x, z) - roadRadius(Math.atan2(z, x))),
    );
  target.lerp(roadSand, fringe * 0.35);
  const patch = fbm(x * 0.35 + 50, z * 0.35 + 50, 64, 64, 11, 3);
  target.lerp(mossy, smooth(0.55, 0.8, patch) * 0.22 * (1 - fringe));
  target.offsetHSL(
    0,
    0,
    (fbm(x * 1.4 + 50, z * 1.4 + 50, 256, 256, 12, 2) - 0.5) * 0.06,
  );
}

/**
 * A disc of rings and spokes following groundAt, painted per vertex so colours blend softly.
 * The seeded per-face jitter is averaged onto the vertices around each face.
 */
function groundGeometry(random: Random): BufferGeometry {
  const rings = 72;
  const spokes = 216;
  const positions = [0, groundAt(0, 0), 0];
  const index: number[] = [];
  for (let j = 1; j <= rings; j++) {
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * TAU;
      const r = (j / rings) * RIM;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      positions.push(x, groundAt(x, z), z);
    }
  }
  const vertex = (j: number, i: number) => 1 + (j - 1) * spokes + (i % spokes);
  for (let i = 0; i < spokes; i++)
    index.push(0, vertex(1, i + 1), vertex(1, i));
  for (let j = 1; j < rings; j++) {
    for (let i = 0; i < spokes; i++) {
      const p = vertex(j, i);
      const q = vertex(j + 1, i);
      const s = vertex(j, i + 1);
      const t = vertex(j + 1, i + 1);
      index.push(p, s, q, s, t, q);
    }
  }
  const ground = new BufferGeometry();
  ground.setAttribute("position", new Float32BufferAttribute(positions, 3));
  ground.setIndex(index);
  ground.computeVertexNormals();

  const count = positions.length / 3;
  const jitter = new Float32Array(count);
  const faces = new Float32Array(count);
  for (let f = 0; f < index.length; f += 3) {
    const amount = (random.next() - 0.5) * 0.018;
    for (let k = 0; k < 3; k++) {
      const v = index[f + k] ?? 0;
      jitter[v] = (jitter[v] ?? 0) + amount;
      faces[v] = (faces[v] ?? 0) + 1;
    }
  }
  const tints = new Float32Array(count * 3);
  const paint = new Color();
  const shade = new Color();
  for (let v = 0; v < count; v++) {
    const x = positions[v * 3] ?? 0;
    const y = positions[v * 3 + 1] ?? 0;
    const z = positions[v * 3 + 2] ?? 0;
    paintVertex(x, z, y, paint, shade);
    paint.offsetHSL(0, 0, ((jitter[v] ?? 0) / (faces[v] || 1)) * 2);
    tints.set([paint.r, paint.g, paint.b], v * 3);
  }
  ground.setAttribute("color", new Float32BufferAttribute(tints, 3));
  return ground;
}

/** Darkens the ground softly under and around buildings, like light blocked at their feet. */
function shadeContacts(ground: BufferGeometry, claims: readonly Claim[]) {
  const position = ground.getAttribute("position");
  const colour = ground.getAttribute("color");
  for (let v = 0; v < position.count; v++) {
    const x = position.getX(v);
    const z = position.getZ(v);
    let light = 1;
    for (const [cx, cz, reach] of claims) {
      if (reach < 0.5) continue;
      const d = Math.hypot(x - cx, z - cz);
      light *= 1 - 0.2 * (1 - smooth(reach * 0.45, reach * 1.05, d));
    }
    if (light < 1)
      colour.setXYZ(
        v,
        colour.getX(v) * light,
        colour.getY(v) * light,
        colour.getZ(v) * light,
      );
  }
  colour.needsUpdate = true;
}

/** The road: five strips across with worn ruts, a soft sandy edge tucked into the grass, and grit. */
function roadGeometry(): BufferGeometry {
  const points: number[] = [];
  const tints: number[] = [];
  const index: number[] = [];
  const stone = new Color(0xc9a98f);
  const dirt = new Color(0xf0d7ac);
  const base = new Color();
  const tint = new Color();
  const across = 5;
  const steps = 720;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * TAU;
    const y = roadHeight(a) + 0.1;
    const centre = roadRadius(a);
    base.lerpColors(dirt, stone, near(a, AREA.village, 0.5));
    for (let k = 0; k < across; k++) {
      const edge = k === 0 || k === across - 1;
      const r =
        centre - HALF_ROAD - 0.12 + (k / (across - 1)) * (HALF_ROAD + 0.12) * 2;
      points.push(Math.cos(a) * r, edge ? y - 0.09 : y, Math.sin(a) * r);
      const grit = valueNoise(i * 0.35, k * 1.7, steps * 0.35, 64, 5) - 0.5;
      tint.copy(base);
      if (edge) tint.lerp(roadSand, 0.5);
      if (k === 1 || k === 3) tint.multiplyScalar(0.94);
      tint.offsetHSL(0, 0, grit * 0.06);
      tints.push(tint.r, tint.g, tint.b);
    }
    if (i < steps) {
      for (let k = 0; k < across - 1; k++) {
        const n = i * across + k;
        index.push(n, n + across, n + 1, n + across, n + across + 1, n + 1);
      }
    }
  }
  const road = new BufferGeometry();
  road.setAttribute("position", new Float32BufferAttribute(points, 3));
  road.setAttribute("color", new Float32BufferAttribute(tints, 3));
  road.setIndex(index);
  road.computeVertexNormals();
  return road;
}

function streakTexture(random: Random): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 256;
  const pen = canvas.getContext("2d");
  if (pen) {
    for (let i = 0; i < 80; i++) {
      pen.fillStyle = `rgba(225,248,255,${0.3 + random.next() * 0.6})`;
      pen.fillRect(
        random.next() * 60,
        random.next() * 256,
        2 + random.next() * 6,
        30 + random.next() * 70,
      );
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(1, 3);
  return texture;
}

export interface Land {
  animate: Animation;
  /** Darkens the ground around every claimed footprint; call once all claims are made. */
  shadeContacts(claims: readonly Claim[]): void;
}

/** Ground, cliffs, road, lake and waterfalls. */
export function buildLand(
  world: Group,
  paint: Paint,
  random: Random,
  scatter: Scatter,
): Land {
  const painted = paint.surface("stone", 0xffffff, { vertexColors: true });
  const ground = groundGeometry(random);
  place(
    ground,
    paint.surface("grass", 0xffffff, { vertexColors: true }),
    world,
  );
  place(
    new CylinderGeometry(RIM, RIM - 0.5, 0.9, 72),
    paint.toon(0x8d6e63),
    world,
    0,
    -0.65,
    0,
  );
  const underside = heightTint(
    lump(new ConeGeometry(RIM - 0.4, 15, 96, 26).rotateX(Math.PI), 0.8, 0.55),
    0xd08f68,
    0x5f4780,
  );
  place(underside, painted, world, 0, -8.5, 0);
  place(
    roadGeometry(),
    paint.surface("gravel", 0xffffff, { vertexColors: true }),
    world,
    0,
    0,
    0,
    false,
  );

  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * TAU;
    scatter.put(
      "box",
      [
        Math.cos(a) * roadRadius(a),
        roadHeight(a) + 0.13,
        Math.sin(a) * roadRadius(a),
      ],
      [0.09, 0.02, 0.46],
      0xfff6d8,
      -a,
    );
  }
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * TAU + 0.11;
    const x = Math.cos(a) * (roadRadius(a) + 1.5);
    const z = Math.sin(a) * (roadRadius(a) + 1.5);
    const y = roadHeight(a);
    scatter.put("post", [x, y, z], [0.3, 1.25, 0.3], 0x4d3a68);
    scatter.put(
      "glow",
      [x, y + 1.35, z],
      [0.14, 0.14, 0.14],
      i % 2 ? 0x74f2ff : 0xffd27a,
    );
  }

  place(
    new CircleGeometry(3.3, 40).rotateX(-Math.PI / 2),
    paint.toon(0x63c4ea, { emissive: 0x2c8fc6, emissiveIntensity: 0.55 }),
    world,
    LAKE.x,
    WATER,
    LAKE.z,
    false,
  );
  for (let i = 0; i < 18; i++) {
    const a = random.next() * TAU;
    const r = 1.1 + random.next() * 2;
    const x = LAKE.x + Math.cos(a) * r;
    const z = LAKE.z + Math.sin(a) * r;
    const pad = 0.22 + random.next() * 0.13;
    scatter.put("disc", [x, WATER + 0.015, z], [pad, 0.02, pad], 0x6fbf73);
    if (i % 3 === 0)
      scatter.put("bloom", [x, WATER + 0.08, z], [0.08, 0.07, 0.08], 0xffb7d5);
  }
  for (let i = 0; i < 38; i++) {
    const a = random.next() * TAU;
    const x = LAKE.x + Math.cos(a) * (3.1 + random.next() * 0.45);
    const z = LAKE.z + Math.sin(a) * (3.1 + random.next() * 0.45);
    const fromRoad = Math.abs(Math.hypot(x, z) - roadRadius(Math.atan2(z, x)));
    if (fromRoad < 1.3 || Math.hypot(x, z) > RIM - 0.4) continue;
    scatter.put(
      "tuft",
      [x, groundAt(x, z), z],
      [0.1, 0.65 + random.next() * 0.5, 0.1],
      0x6da867,
    );
  }
  for (let i = 0; i < 520; i++) {
    const a = random.next() * TAU;
    const s = 0.11 + random.next() * 0.22;
    if (near(a, AREA.lake, 0.14) > 0.5) continue;
    const leaf =
      random.next() < 0.82
        ? random.pick([0x6fbe63, 0x4f9a6b, 0x8fd16b])
        : random.pick([0xf4a4b8, 0xffd9a0]);
    scatter.put(
      "vine",
      [
        Math.cos(a) * (RIM - 0.08),
        -0.35 - random.next() * 0.85,
        Math.sin(a) * (RIM - 0.08),
      ],
      [s, s * 1.3, s],
      leaf,
      random.next() * TAU,
    );
  }

  const flowing = streakTexture(random);
  const fall = new MeshBasicMaterial({
    map: flowing,
    transparent: true,
    side: DoubleSide,
    depthWrite: false,
    fog: false,
  });
  for (const [a, width] of [
    [AREA.lake, 2.1],
    [AREA.highland + 0.22, 1.1],
  ] as const) {
    const sheet = place(
      new PlaneGeometry(width, 19),
      fall,
      world,
      Math.cos(a) * (RIM + 0.05),
      -9.3,
      Math.sin(a) * (RIM + 0.05),
      false,
    );
    sheet.rotation.y = Math.PI / 2 - a;
  }
  return {
    animate(_time, delta) {
      flowing.offset.y += 0.5 * delta;
    },
    shadeContacts(claims) {
      shadeContacts(ground, claims);
    },
  };
}

/** Footprints of placed buildings and props, so scattered trees keep clear of them. */
export type Claim = readonly [x: number, z: number, reach: number];

export function isFree(
  claims: readonly Claim[],
  x: number,
  z: number,
  gap = 0.9,
): boolean {
  const r = Math.hypot(x, z);
  return (
    Math.abs(r - roadRadius(Math.atan2(z, x))) > HALF_ROAD + 0.45 &&
    r < RIM - 0.7 &&
    r > 2.3 &&
    Math.hypot(x - LAKE.x, z - LAKE.z) > 3.35 &&
    claims.every(
      ([cx, cz, reach]) => Math.hypot(x - cx, z - cz) > reach + gap * 0.3,
    )
  );
}

/** A group standing on the ground at a compass angle and radius, facing outward. */
export function anchor(
  world: Group,
  claims: Claim[],
  angle: number,
  radius: number,
  reach = 2,
): Group {
  const x = Math.cos(angle) * radius;
  const z = Math.sin(angle) * radius;
  const group = new Group();
  group.position.set(x, groundAt(x, z), z);
  group.rotation.y = Math.PI / 2 - angle;
  claims.push([x, z, reach]);
  world.add(group);
  return group;
}

const blossoms = [0xf4a4b8, 0xffc58a, 0x7dd3bb, 0xee8ba4, 0xffd9a0, 0xf7b7d2];
const pineTones = [0x2f7a63, 0x3c8f6c, 0x256a62, 0x4da078];

export function roundTree(
  scatter: Scatter,
  random: Random,
  x: number,
  z: number,
  s: number,
) {
  const y = groundAt(x, z);
  const leaf = random.pick(blossoms);
  scatter.put("trunk", [x, y, z], [s, s * 1.1, s], 0x7a5548);
  scatter.put(
    "puff",
    [x, y + 1.35 * s, z],
    [0.85 * s, 0.8 * s, 0.85 * s],
    leaf,
    random.next() * TAU,
  );
  scatter.put(
    "puff",
    [x + 0.2 * s, y + 2 * s, z - 0.1 * s],
    [0.55 * s, 0.52 * s, 0.55 * s],
    leaf,
    random.next() * TAU,
  );
  scatter.put(
    "puff",
    [x - 0.42 * s, y + 1.72 * s, z + 0.3 * s],
    [0.5 * s, 0.48 * s, 0.5 * s],
    leaf,
    random.next() * TAU,
  );
}

function pine(
  scatter: Scatter,
  random: Random,
  x: number,
  z: number,
  s: number,
) {
  const y = groundAt(x, z);
  const tone = random.pick(pineTones);
  scatter.put("trunk", [x, y, z], [s * 0.9, s * 0.7, s * 0.9], 0x5e4438);
  for (let k = 0; k < 3; k++) {
    const width = (0.95 - k * 0.24) * s;
    scatter.put(
      "cone",
      [x, y + (0.5 + k * 0.72) * s, z],
      [width, 1.25 * s, width],
      // Younger growth on the upper tiers is a little lighter and yellower.
      new Color(tone).offsetHSL(k * -0.008, k * 0.02, k * 0.03),
      random.next() * TAU,
    );
  }
}

/** Grass tufts hugging the foot of a rock. */
export function rockTufts(
  scatter: Scatter,
  random: Random,
  x: number,
  z: number,
  s: number,
) {
  for (let k = 0; k < 4; k++) {
    const a = random.next() * TAU;
    const tx = x + Math.cos(a) * s * 1.05;
    const tz = z + Math.sin(a) * s * 1.05;
    scatter.put(
      "tuft",
      [tx, groundAt(tx, tz) - 0.02, tz],
      [0.07, 0.18 + random.next() * 0.2, 0.07],
      random.pick([0x6da867, 0x7cc15f, 0x5fb351]),
      random.next(),
    );
  }
}

/** Trees, rocks, grass and flowers, chosen per neighbourhood. Runs after every claim is made. */
export function coverGround(
  claims: readonly Claim[],
  random: Random,
  scatter: Scatter,
) {
  // New detail draws from its own seed so the approved layout keeps its random sequence.
  const tufts = createRandom(5150);
  for (let i = 0; i < 2600; i++) {
    const a = random.next() * TAU;
    const r = Math.sqrt(random.next()) * RIM;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (!isFree(claims, x, z)) continue;
    const chance = random.next();
    const y = groundAt(x, z);
    if (near(a, AREA.garden, 0.5) > 0.5) continue;
    if (near(a, AREA.forest, 0.62) > 0.45) {
      if (chance < 0.22) pine(scatter, random, x, z, 0.8 + random.next() * 0.9);
      else if (chance < 0.3) {
        scatter.put("post", [x, y, z], [0.42, 0.28, 0.42], 0xfff2df);
        scatter.put("bloom", [x, y + 0.34, z], [0.2, 0.13, 0.2], 0xe2574c);
      } else if (chance < 0.55)
        scatter.put(
          "tuft",
          [x, y, z],
          [0.11, 0.42, 0.11],
          0x2f7a63,
          random.next(),
        );
    } else if (near(a, AREA.highland, 0.6) > 0.45) {
      if (chance < 0.1) {
        const s = 0.3 + random.next() * 0.6;
        scatter.put(
          "rock",
          [x, y + s * 0.35, z],
          [s, s * 0.75, s],
          random.pick([0xa791b6, 0x8b7a9c, 0xc7b6cd]),
          random.next() * TAU,
        );
        rockTufts(scatter, tufts, x, z, s);
      } else if (chance < 0.15)
        pine(scatter, random, x, z, 0.55 + random.next() * 0.45);
      else if (chance < 0.35)
        scatter.put(
          "tuft",
          [x, y, z],
          [0.1, 0.34, 0.1],
          0xb9a15e,
          random.next(),
        );
    } else if (near(a, AREA.village, 0.55) > 0.45) {
      if (chance < 0.018) roundTree(scatter, random, x, z, 0.85);
      else if (chance < 0.06)
        scatter.put(
          "bloom",
          [x, y + 0.14, z],
          [0.17, 0.15, 0.17],
          random.pick([0xf4a4b8, 0x7cc15f]),
        );
    } else if (near(a, AREA.meadow, 0.55) > 0.4) {
      if (chance < 0.45) {
        scatter.put(
          "bloom",
          [x, y + 0.17, z],
          [0.075, 0.075, 0.075],
          random.pick([0xfff2a6, 0xffffff, 0xf5a6c8, 0xc6a6ff]),
        );
      } else if (chance < 0.85) {
        scatter.put(
          "tuft",
          [x, y, z],
          [0.11, 0.38 + random.next() * 0.3, 0.11],
          random.pick([0x74c655, 0x5fb351]),
          random.next(),
        );
      } else if (chance < 0.862)
        roundTree(scatter, random, x, z, 1 + random.next() * 0.5);
    } else if (chance < 0.07)
      roundTree(scatter, random, x, z, 0.85 + random.next() * 0.7);
    else if (chance < 0.2)
      scatter.put(
        "tuft",
        [x, y, z],
        [0.11, 0.34, 0.11],
        0x74c655,
        random.next(),
      );
  }
}
