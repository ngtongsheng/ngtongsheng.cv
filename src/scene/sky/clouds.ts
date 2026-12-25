/** Soft pictures of clouds behind, beside and below the island, always facing the camera. */
import {
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  type IUniform,
  LinearFilter,
  LinearMipmapLinearFilter,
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

export const cloudPlaces: readonly CloudPlace[] = [
  // Behind the island: the cafe's still was approved with clouds at these places.
  { shape: "saddle", at: [-34, -4.5, -70], width: 36 },
  { shape: "heap", at: [-8, -5.5, -95], width: 46, flip: true },
  { shape: "slope", at: [17, -3, -78], width: 27 },
  { shape: "bank", at: [36, -7, -88], width: 48 },
  { shape: "puff", at: [30, 0.8, -60], width: 12 },
  // Close behind the cafe, so that the wide view has open sky behind the smoke of its chimney.
  { shape: "heap", at: [4.3, -2, -23.7], width: 14.3 },
  { shape: "puff", at: [-22, 1, -60], width: 11, flip: true },
  // At both sides, about as high as the rock.
  { shape: "tower", at: [-46, -13, -41], width: 34 },
  { shape: "slope", at: [58, -13, -26], width: 32, flip: true },
  { shape: "puff", at: [-34, -14, -1], width: 15 },
  { shape: "saddle", at: [53, -25, -10], width: 26, flip: true },
  // A broken layer far below.
  { shape: "bank", at: [-57, -93, -89], width: 54, flip: true },
  { shape: "heap", at: [70, -84, -71], width: 46 },
  { shape: "saddle", at: [-95, -103, -130], width: 60 },
  { shape: "slope", at: [59, -145, -144], width: 50 },
  { shape: "puff", at: [8, -126, -113], width: 26 },
  // In front of the rock and below the grass.
  { shape: "heap", at: [-13.5, 0, 44], width: 17, flip: true },
  { shape: "tower", at: [29, 2.4, 47], width: 15, flip: true },
];

const cloudMiddles = new Map(
  cloudPlaces.map((cloud) => [cloud, new Vector3(...cloud.at)]),
);

/**
 * All clouds as seen from `eye`, the farthest first, and how many of them lie behind the nearer waterfall, whose lips are
 * at `falls`: the others are drawn over it.
 */
export function cloudOrder(eye: Vector3, falls: readonly Vector3[]) {
  const away = new Map(
    [...cloudMiddles].map(([cloud, at]) => [cloud, eye.distanceTo(at)]),
  );
  const distance = (cloud: CloudPlace) => away.get(cloud) ?? 0;
  const toFalls = Math.min(...falls.map((lip) => eye.distanceTo(lip)));
  const order = [...cloudPlaces].sort((a, b) => distance(b) - distance(a));
  return {
    order,
    behind: order.filter((cloud) => distance(cloud) >= toFalls).length,
  };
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
  const layer = (renderOrder: number) => {
    const { geometry, fill } = cloudGeometry(rows);
    const mesh = new Mesh(geometry, material);
    mesh.name = "clouds";
    mesh.frustumCulled = false;
    mesh.renderOrder = renderOrder;
    group.add(mesh);
    return fill;
  };
  // Before everything else one can see through: smoke, glass and lamp light lie in front of them.
  const fillFar = layer(-1);
  // Over the falls and their mist.
  const fillNear = layer(-0.3);
  let drawn: ReturnType<typeof cloudOrder> = { order: [], behind: 0 };
  return {
    group,
    /** Far ones first. `eye` is the camera without its lean, so that the pointer never changes the order. */
    sort(eye: Vector3) {
      const next = cloudOrder(eye, falls);
      if (
        next.behind === drawn.behind &&
        next.order.every((cloud, i) => cloud === drawn.order[i])
      )
        return;
      drawn = next;
      fillFar(next.order.slice(0, next.behind));
      fillNear(next.order.slice(next.behind));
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
