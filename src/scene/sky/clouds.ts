/** Soft pictures of clouds all round and below the island, always facing the camera. */
import {
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  type IUniform,
  LinearFilter,
  LinearMipmapLinearFilter,
  MathUtils,
  Mesh,
  PlaneGeometry,
  RedFormat,
  ShaderMaterial,
  Texture,
  Vector2,
  Vector3,
} from "three";
import type { CloudShape, SkyFiles } from "./load-sky";
import { SKY_GRADIENT, skyUniforms } from "./sky";
import type { SkyLook } from "./sky-looks";

export interface CloudPlace {
  shape: CloudShape;
  /** The middle of the cloud, in metres. */
  at: readonly [number, number, number];
  /** Width of the picture; the cloud fills about four fifths of it. */
  width: number;
  /** Mirrored, so that a shape can come twice. */
  flip?: boolean;
}

/** Pictures are twice as wide as high. */
export const CLOUD_ASPECT = 2;
/** Metres a cloud drifts to either side of its place, too slowly to see it turn round. */
export const CLOUD_DRIFT = 2;

/** The middle of the island, which the camera circles. */
const MIDDLE = { x: 8, z: 11 };

/** A cloud at `angle` degrees round the island, 0 in the south and 90 in the east, and `away` metres from its middle. */
function round(
  angle: number,
  away: number,
  height: number,
  shape: CloudShape,
  width: number,
  flip = false,
): CloudPlace {
  const turn = MathUtils.degToRad(angle);
  const at = [
    MIDDLE.x + away * Math.sin(turn),
    height,
    MIDDLE.z + away * Math.cos(turn),
  ] as const;
  return { shape, at, width, flip };
}

/**
 * All stay below the grass with their tops, so that none can cover anything on the island, whatever the angle: the
 * camera is always above it.
 */
export const cloudPlaces: readonly CloudPlace[] = [
  // A loose ring as high as the rock.
  round(10, 50, -13, "heap", 22),
  round(36, 59, -20, "saddle", 26, true),
  round(66, 50, -17, "puff", 13),
  round(84, 60, -12, "tower", 24),
  round(110, 63, -22, "bank", 34),
  round(140, 51, -12, "slope", 22),
  round(166, 58, -9, "heap", 26, true),
  round(192, 49, -15, "puff", 14, true),
  round(214, 60, -14, "saddle", 30),
  round(246, 50, -18, "heap", 20),
  round(272, 59, -10, "tower", 28, true),
  round(300, 49, -20, "puff", 15),
  round(328, 60, -15, "slope", 30, true),
  // A broken layer far below.
  round(22, 96, -78, "bank", 50),
  round(70, 84, -66, "heap", 36, true),
  round(120, 100, -90, "saddle", 52),
  round(158, 78, -72, "puff", 24),
  round(200, 98, -84, "slope", 46),
  round(242, 86, -64, "bank", 44, true),
  round(288, 102, -92, "heap", 46),
  round(334, 80, -70, "saddle", 34, true),
  // Banks all round, beyond the camera's circle: only those on the far side of the island are ever in the picture.
  round(4, 168, -42, "bank", 56),
  round(31, 182, -45, "heap", 46, true),
  round(55, 160, -36, "slope", 38),
  round(86, 178, -46, "bank", 60, true),
  round(113, 164, -39, "saddle", 44),
  round(139, 184, -47, "tower", 44),
  round(168, 170, -42, "bank", 52, true),
  round(196, 160, -36, "heap", 42),
  round(221, 180, -46, "saddle", 54, true),
  round(252, 166, -40, "bank", 50),
  round(279, 184, -46, "slope", 48, true),
  round(305, 162, -37, "heap", 40),
  round(333, 178, -46, "saddle", 50),
];

const cloudMiddles = new Map(
  cloudPlaces.map((cloud) => [cloud, new Vector3(...cloud.at)]),
);

/**
 * What is drawn after what, as seen from `eye`: the waterfalls, whose lips are at `falls`, by their index and the
 * farthest first, and the clouds in one layer behind all falls, one between each two and one in front, each with its
 * farthest cloud first.
 */
export function cloudOrder(eye: Vector3, falls: readonly Vector3[]) {
  const fallsAway = falls
    .map((lip, index) => ({ index, away: eye.distanceTo(lip) }))
    .sort((a, b) => b.away - a.away);
  const layers: CloudPlace[][] = [[], ...falls.map(() => [])];
  const cloudsAway = [...cloudMiddles]
    .map(([cloud, at]) => ({ cloud, away: eye.distanceTo(at) }))
    .sort((a, b) => b.away - a.away);
  for (const { cloud, away } of cloudsAway)
    layers[fallsAway.filter((fall) => fall.away > away).length]?.push(cloud);
  return { layers, falls: fallsAway.map(({ index }) => index) };
}

/** Before everything else one can see through: smoke, glass and lamp light lie in front of clouds and falls. */
const FARTHEST = -1;
/** From one layer of clouds to the next, with a waterfall in between. */
const LAYER = 0.2;

/** Where the clouds behind the fall that is `rank` falls from the farthest are drawn; the fall itself comes after them. */
export function layerOrder(rank: number): number {
  return FARTHEST + rank * LAYER;
}

/** One quad per cloud, with room for all of them, drawn in the order last given. */
function cloudGeometry(rows: SkyFiles["clouds"]["rows"]) {
  const quad = new PlaneGeometry(1, 1);
  const geometry = new InstancedBufferGeometry();
  geometry.index = quad.index;
  geometry.setAttribute("position", quad.getAttribute("position"));
  const perCloud = (width: number) =>
    new InstancedBufferAttribute(
      new Float32Array(cloudPlaces.length * width),
      width,
    ).setUsage(DynamicDrawUsage);
  const place = perCloud(4);
  const kind = perCloud(2);
  geometry.setAttribute("place", place);
  geometry.setAttribute("kind", kind);
  return {
    geometry,
    fill(clouds: readonly CloudPlace[]) {
      for (const [i, { at, width, shape, flip }] of clouds.entries()) {
        place.setXYZW(i, ...at, width);
        kind.setXY(i, rows[shape], flip ? 1 : 0);
      }
      place.needsUpdate = true;
      kind.needsUpdate = true;
      // Without a cloud the layer costs no draw call.
      geometry.instanceCount = clouds.length;
    },
  };
}

/** `sun` is the direction in which the look's sun or moon shines, `falls` holds the lips of the waterfalls. */
export function createClouds(
  { sheet, rows }: SkyFiles["clouds"],
  look: SkyLook,
  sun: Vector3,
  falls: readonly Vector3[],
  time: IUniform<number>,
) {
  const texture = new Texture(sheet);
  texture.format = RedFormat;
  texture.flipY = false;
  texture.unpackAlignment = 1;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.needsUpdate = true;

  const { stops, glow, clouds } = look;
  const { lit, shade, cover, clear, reach, fade, rim } = clouds;
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      ...skyUniforms({ stops: clouds.haze ?? stops, glow }, sun),
      sheet: { value: texture },
      rows: { value: Object.keys(rows).length },
      time,
      lit: { value: new Vector3(...lit) },
      shade: { value: new Vector3(...shade) },
      cover: { value: cover },
      clear: { value: clear },
      reach: { value: reach },
      fade: { value: new Vector2(...fade) },
      rim: { value: new Vector3(...rim) },
    },
    vertexShader: `
      uniform float time;
      uniform vec3 toSun;
      attribute vec4 place;
      attribute vec2 kind;
      varying vec3 vAim;
      varying vec2 vAt;
      varying float vRow;
      varying float vLeft;
      varying vec2 vSunSide;
      void main() {
        vec3 middle = place.xyz;
        middle.x += ${CLOUD_DRIFT.toFixed(1)} * sin(time * 0.02 + place.x + place.z);
        vec3 toEye = normalize(cameraPosition - middle);
        vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), toEye));
        vec3 up = cross(toEye, right);
        vec3 world = middle
          + place.w * (right * position.x + up * position.y / ${CLOUD_ASPECT.toFixed(1)});
        vAim = world - cameraPosition;
        vAt = position.xy + 0.5;
        vRow = kind.x;
        // How far the light comes from the left of the picture, before it is mirrored.
        vLeft = clamp(0.5 - 0.65 * dot(right, toSun), 0.0, 1.0);
        // Where on the picture the sun is, from its middle.
        vSunSide = normalize(vec2(dot(right, toSun), dot(up, toSun)) + 1e-4);
        if (kind.y > 0.5) {
          vAt.x = 1.0 - vAt.x;
          vLeft = 1.0 - vLeft;
          vSunSide.x = -vSunSide.x;
        }
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
      }`,
    // Each row holds three grey pictures: light from the left, light from the right (both as roots) and cover.
    fragmentShader: `
      ${SKY_GRADIENT}
      uniform sampler2D sheet;
      uniform float rows;
      uniform vec3 lit;
      uniform vec3 shade;
      uniform float cover;
      uniform float clear;
      uniform float reach;
      uniform vec2 fade;
      uniform vec3 rim;
      varying vec3 vAim;
      varying vec2 vAt;
      varying float vRow;
      varying float vLeft;
      varying vec2 vSunSide;
      float grey(float column, vec2 at) {
        // The outermost pixels are empty; staying off them keeps the picture next door out.
        vec2 inside = clamp(at, 0.01, 0.99);
        return texture2D(sheet, vec2((column + inside.x) / 3.0, (vRow + 1.0 - inside.y) / rows)).r;
      }
      void main() {
        float thick = grey(2.0, vAt);
        if (thick < 0.004) discard;
        float light = mix(grey(1.0, vAt), grey(0.0, vAt), vLeft);
        vec3 colour = mix(shade, lit, smoothstep(0.05, 0.85, light * light));
        float away = length(vAim);
        vec3 aim = vAim / away;
        // The edge toward the sun is where the cloud thins out a little further that way.
        float edge = clamp(thick - grey(2.0, vAt + vSunSide * vec2(0.02, 0.04)), 0.0, 1.0);
        colour += rim * edge * sunward(aim);
        float haze = 1.0 - exp(-max(away - clear, 0.0) / reach);
        // A cloud that the camera flies into thins out instead of being cut.
        float near = smoothstep(fade.x, fade.y, away);
        gl_FragColor = vec4(mix(colour, skyColour(aim), haze), thick * cover * near);
      }`,
  });
  const group = new Group();
  const fills = [null, ...falls].map((_, rank) => {
    const { geometry, fill } = cloudGeometry(rows);
    const mesh = new Mesh(geometry, material);
    mesh.name = "clouds";
    mesh.frustumCulled = false;
    mesh.renderOrder = layerOrder(rank);
    group.add(mesh);
    return fill;
  });
  let drawn: CloudPlace[][] = [];
  return {
    group,
    /**
     * Far ones first. `eye` is the camera without its lean, so that the pointer never changes the order.
     * Returns the falls by their index, the farthest first, for the falls to follow.
     */
    sort(eye: Vector3): readonly number[] {
      const next = cloudOrder(eye, falls);
      for (const [rank, layer] of next.layers.entries()) {
        const before = drawn[rank];
        if (
          layer.length !== before?.length ||
          layer.some((cloud, i) => cloud !== before[i])
        )
          fills[rank]?.(layer);
      }
      drawn = next.layers;
      return next.falls;
    },
    /** Also shapes the mist of the falls. */
    texture,
    /** The picture; geometry and material go with the rest of the scene. */
    dispose() {
      texture.dispose();
      sheet.close();
    },
  };
}
