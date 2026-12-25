/** Pollen by day and fireflies by night: points that the vertex shader moves. */
import {
  AdditiveBlending,
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  type IUniform,
  Points,
  ShaderMaterial,
  Vector3,
} from "three";
import layout from "../../../public/scene/land/layout.json";
import { WIND_DIRECTION } from "../wind";
import type { SkyLook } from "./sky-looks";

export const POLLEN = 560;
export const FIREFLIES = 110;

/** Linear colours. Deeper than they should look, since the tone pass pales bright light. */
const POLLEN_GOLD = new Vector3(2.0, 1.6, 0.8);
const FIREFLY_GREEN = new Vector3(0.75, 1.5, 0.08);

/** The camp in the forest has most fireflies; the reeds of the pond and the great tree have a few. */
const SWARMS = [
  { around: ["cabin", "tent", "camp-fire"], radius: 5.5, share: 0.8 },
  { around: ["pond"], radius: 4.6, share: 0.12 },
  { around: ["great-tree"], radius: 2.8, share: 0.08 },
] as const;

type PlaceName = keyof typeof layout.places;

/** 0 to 1, the same on every visit. */
function chance(i: number, which: number) {
  const v = Math.sin(i * 12.9898 + which * 78.233) * 43758.5453;
  return v - Math.floor(v);
}

/** A point on the ground within `radius` of the middle of the places. */
function spot(i: number, around: readonly PlaceName[], radius: number) {
  const middle = new Vector3();
  for (const name of around)
    middle.add(new Vector3().fromArray(layout.places[name].at));
  middle.divideScalar(around.length);
  const far = radius * Math.sqrt(chance(i, 1));
  const way = 2 * Math.PI * chance(i, 2);
  middle.x += far * Math.cos(way);
  middle.z += far * Math.sin(way);
  return middle;
}

/** Whether a place lies on the island, seen from above. */
export function onIsland(x: number, z: number) {
  let inside = false;
  for (const [i, [ax = 0, , az = 0]] of layout.rim.entries()) {
    const [bx = 0, , bz = 0] = layout.rim.at(i - 1) ?? [];
    if (az > z !== bz > z && x < ax + ((bx - ax) * (z - az)) / (bz - az))
      inside = !inside;
  }
  return inside;
}

/** Over the lawns round every place in turn, so that any first part of them covers the whole island. */
function pollenHome(i: number) {
  const names = Object.keys(layout.places) as PlaceName[];
  const name = names[i % names.length] ?? "cafe";
  const { radius, height } = layout.places[name];
  let home = spot(i, [name], radius + 4);
  // Off the edge it would hang in front of the sky like dust.
  if (!onIsland(home.x, home.z)) home = spot(i, [name], radius);
  // Round the great tree it hangs up to the crown.
  const top = name === "great-tree" ? height * 0.8 : 2.8;
  home.y += 0.4 + top * chance(i, 3);
  return home;
}

function fireflyHome(i: number) {
  let left = (i * 0.618) % 1;
  const swarm =
    SWARMS.find(({ share }) => {
      left -= share;
      return left < 0;
    }) ?? SWARMS[0];
  const home = spot(i, swarm.around, swarm.radius);
  // It swings 0.3 m up and down, so it stays 0.3 to 2 m above the ground.
  home.y += 0.6 + 1.1 * chance(i, 3);
  return home;
}

/**
 * Round soft points of `size` metres. `drift` moves `at`, a point at its home, and sets `shine`, 0 to 1; it has the
 * uniform `time` and `seed`, four numbers of its own.
 */
function swarm(
  name: string,
  homes: Vector3[],
  { size, colour, drift }: { size: number; colour: Vector3; drift: string },
  strength: number,
  time: IUniform<number>,
  viewHeight: IUniform<number>,
) {
  const geometry = new BufferGeometry()
    .setAttribute(
      "position",
      new Float32BufferAttribute(
        homes.flatMap((home) => home.toArray()),
        3,
      ),
    )
    .setAttribute(
      "seed",
      new Float32BufferAttribute(
        homes.flatMap((_, i) => [4, 5, 6, 7].map((k) => chance(i, k))),
        4,
      ),
    );
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: {
      time,
      viewHeight,
      strength: { value: strength },
      colour: { value: colour },
    },
    vertexShader: `
      uniform float time;
      uniform float viewHeight;
      uniform float strength;
      attribute vec4 seed;
      varying float vAlpha;
      void main() {
        vec3 at = position;
        float shine;
        ${drift}
        vec4 seen = viewMatrix * vec4(at, 1.0);
        float away = length(seen.xyz);
        float pixels = ${size.toFixed(3)} * projectionMatrix[1][1] * viewHeight * 0.5 / -seen.z;
        // Never under 3 pixels, where it would sparkle like noise: it grows fainter instead.
        float small = min(pixels / 3.0, 1.0);
        vAlpha = strength * shine * small * small;
        gl_PointSize = max(pixels, 3.0);
        gl_Position = vAlpha > 0.004 ? projectionMatrix * seen : vec4(0.0, 0.0, 2.0, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 colour;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float fall = (0.8 * exp(-14.0 * d * d) + 0.2 * exp(-3.0 * d * d)) * smoothstep(1.0, 0.7, d);
        gl_FragColor = vec4(colour, fall * vAlpha);
      }`,
  });
  const points = new Points(geometry, material);
  points.name = name;
  points.frustumCulled = false;
  points.renderOrder = 2.5;
  return points;
}

/** Carried a few metres downwind, unseen as it starts over, and bobbing about. Fades far off and close to the eye. */
const POLLEN_DRIFT = `
  float life = fract(seed.x + time * (0.015 + 0.02 * seed.y));
  at.xz += vec2(${WIND_DIRECTION.join(", ")}) * (life - 0.5) * 3.0;
  at += 0.3 * vec3(
    sin(time * (0.21 + 0.3 * seed.z) + 6.2832 * seed.w),
    sin(time * (0.33 + 0.3 * seed.w) + 6.2832 * seed.y),
    cos(time * (0.17 + 0.3 * seed.y) + 6.2832 * seed.z));
  float far = length(at - cameraPosition);
  shine = smoothstep(0.0, 0.15, life) * (1.0 - smoothstep(0.85, 1.0, life))
    * (0.7 + 0.3 * sin(time * (0.6 + seed.w) + 6.2832 * seed.z))
    * smoothstep(6.0, 11.0, far) * (1.0 - smoothstep(40.0, 85.0, far));
`;

/** Loops of a metre or so, and a light that comes and goes every two to four seconds. */
const FIREFLY_DRIFT = `
  float a = time * (0.35 + 0.3 * seed.x) + 6.2832 * seed.y;
  float b = time * (0.23 + 0.2 * seed.z) + 6.2832 * seed.w;
  at.x += 0.6 * sin(a) + 0.3 * sin(2.3 * b);
  at.z += 0.6 * cos(b) + 0.3 * cos(1.9 * a);
  at.y += 0.3 * sin(1.7 * b + 6.2832 * seed.x);
  shine = 0.08 + 0.92 * smoothstep(0.0, 0.85, sin(time * (1.5 + 1.6 * seed.w) + 6.2832 * seed.z));
`;

export function createSpecks(
  strengths: SkyLook["specks"],
  time: IUniform<number>,
  viewHeight: IUniform<number>,
) {
  const kinds = [
    {
      name: "pollen",
      count: POLLEN,
      strength: strengths.pollen,
      home: pollenHome,
      size: 0.13,
      colour: POLLEN_GOLD,
      drift: POLLEN_DRIFT,
    },
    {
      name: "fireflies",
      count: FIREFLIES,
      strength: strengths.fireflies,
      home: fireflyHome,
      size: 0.3,
      colour: FIREFLY_GREEN,
      drift: FIREFLY_DRIFT,
    },
  ].map((kind) => {
    const points = swarm(
      kind.name,
      Array.from({ length: kind.count }, (_, i) => kind.home(i)),
      kind,
      kind.strength,
      time,
      viewHeight,
    );
    points.visible = kind.strength > 0;
    return { ...kind, points };
  });
  const setFoliage = (share: number) => {
    for (const { points, count, strength } of kinds)
      points.geometry.setDrawRange(
        0,
        strength > 0 ? Math.round(count * share) : 0,
      );
  };
  setFoliage(1);
  return {
    group: new Group().add(...kinds.map(({ points }) => points)),
    /** The share of the quality tier that stays. */
    setFoliage,
  };
}
