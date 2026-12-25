/** One wind over the whole island: a light breeze, gust fronts from the west, and how each plant answers them. */

/** Where the wind blows to, as x and z of the scene: from the west, a little to the south. Smoke leans this way too. */
export const WIND_DIRECTION: readonly [number, number] = [0.944, 0.33];

export type Manner = "bend" | "hang" | "flutter" | "float" | "still";

export interface WindAnswer {
  manner: Manner;
  /** Metres that the freest point moves in a full gust. */
  reach: number;
  /**
   * How much lighter the tips of a bending plant turn as a gust passes, as a share of their colour. A few
   * centimetres are a pixel or two from the wide view, so there this is what shows a gust crossing the grass.
   */
  sheen?: number;
}

const STILL: WindAnswer = { manner: "still", reach: 0 };
const BEND: WindAnswer = { manner: "bend", reach: 0.05 };
const HANG: WindAnswer = { manner: "hang", reach: 0.07 };

const ANSWERS: [name: RegExp, answer: WindAnswer][] = [
  [/^grass-/, { ...BEND, sheen: 1.6 }],
  [/^flowers-/, BEND],
  [/^reeds$/, { manner: "bend", reach: 0.08 }],
  [/^vine-/, HANG],
  [/^leaves$/, { manner: "flutter", reach: 0.025 }],
  [/^lily-pad(-flower)?$/, { manner: "float", reach: 0.025 }],
];

/**
 * By the node's name, so that no set has to be exported again. A node that the manifest marks still and that is
 * not named here is solid; every other copy is a plant and bends.
 */
export function windAnswer(node: string, still: boolean): WindAnswer {
  const named = ANSWERS.find(([name]) => name.test(node));
  return named?.[1] ?? (still ? STILL : BEND);
}

const [x, z] = WIND_DIRECTION;

/**
 * For a vertex shader that has a `time` uniform. `windAt` is 0 to 1 at a place (x, z): a breeze, and on top of it
 * gust fronts (`gustAt`) about 9 m long, 18 m apart, that travel downwind at 5 m/s.
 */
export const WIND_GLSL = `
  const vec2 WIND = vec2(${x}, ${z});
  const vec2 ACROSS = vec2(-${z}, ${x});

  float gustAt(vec2 place) {
    float front = (dot(place, WIND) + 1.5 * sin(dot(place, ACROSS) * 0.23) - time * 5.0) / 18.0;
    float bump = max(0.0, sin(6.2832 * front));
    return bump * bump * (0.65 + 0.1 * sin(floor(front) * 2.4));
  }

  float windAt(vec2 place) {
    float breeze = 0.18 + 0.07 * sin(time * 1.3 - dot(place, WIND) * 0.9 + dot(place, ACROSS) * 0.7);
    return breeze + gustAt(place);
  }
`;

/**
 * Moves `world`, a point of a copy. Stored positions run from 0 at the mesh's lowest point, so `top` is the
 * highest one, `position.x` of a leaf card runs from its stalk to its tip, and the length of a column of the
 * copy's matrix is the metres that 1 stands for. Never past `reach`, except a pad, which drifts up to twice it.
 */
const SWAYS: Record<Manner, string> = {
  still: "",
  // From the foot: the lowest point stays where it is. Short plants move less.
  bend: `
    float height = clamp(position.y / top, 0.0, 1.0);
    float size = clamp(length(instanceMatrix[1].xyz) * top / 0.25, 0.35, 1.0);
    world.xz += WIND * (gust * reach * size * height * height);
    vColour *= 1.0 + sheen * gustAt(stand) * height * vec3(1.15, 1.0, 0.6);
  `,
  // From the top. A tress lies along a wall or rock that faces along its own +x, so it only swings outward and
  // sideways: what would push it in pushes it out.
  hang: `
    float low = clamp(1.0 - position.y / top, 0.0, 1.0);
    float size = clamp(length(instanceMatrix[1].xyz) / 1.2, 0.6, 1.0);
    vec2 outward = normalize((modelMatrix * instanceMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xz);
    vec2 side = vec2(-outward.y, outward.x);
    vec2 way = outward * abs(dot(WIND, outward)) + side * dot(WIND, side);
    world.xz += way * (gust * reach * size * low * low);
  `,
  // The whole crown leans a little, and each leaf turns about its stalk, which stays on the twig.
  flutter: `
    float size = clamp(length(instanceMatrix[0].xyz) / 0.2, 0.4, 1.0);
    float flap = sin(time * (6.0 + 3.0 * own) + own * 6.2832) * (0.35 + 0.65 * strength);
    world.xz += WIND * (strength * 0.4 * reach * size);
    world.xyz += vec3(ACROSS.x * 0.5, 0.85, ACROSS.y * 0.5) * (flap * position.x * 0.6 * reach * size);
  `,
  // The whole pad as one, so it stays level. It only bobs upward and never dips under the water. Pads that lie on
  // each other move almost together, by place and not by `own`, or one would keep surfacing through the other.
  float: `
    vec2 drift = vec2(sin(time * 0.7 + stand.x * 0.4), cos(time * 0.53 + stand.y * 0.4));
    world.xz += (WIND * strength + drift * 0.6) * reach;
    world.y += 0.004 * (1.0 + sin(time * 1.5 + stand.x * 0.4 + stand.y * 0.3));
  `,
};

/**
 * Goes after `world` in the main of a copy's vertex shader, with WIND_GLSL above it, the uniforms `reach`,
 * `sheen` and `top`, and the `vColour` it hands on. A plant feels the wind where it stands, and answers a little
 * more or less than its neighbour.
 */
export function swayGlsl(manner: Manner): string {
  if (manner === "still") return "";
  return `
    vec2 stand = (modelMatrix * instanceMatrix[3]).xz;
    float own = fract(sin(dot(stand, vec2(12.9898, 78.233))) * 43758.5453);
    float strength = windAt(stand);
    float gust = strength * (0.75 + 0.25 * own) * (0.85 + 0.15 * sin(time * (4.0 + 2.0 * own) + own * 6.2832));
    ${SWAYS[manner]}
  `;
}
