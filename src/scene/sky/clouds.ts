/** Soft pictures of clouds behind, beside and below the island, always facing the camera. */
import {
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
  Vector3,
} from "three";
import type { CloudShape, SkyFiles } from "./load-sky";
import { SKY_GRADIENT, skyStops } from "./sky";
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

/** One quad per cloud, drawn in the order given. */
function cloudGeometry(
  places: readonly CloudPlace[],
  rows: SkyFiles["clouds"]["rows"],
) {
  const quad = new PlaneGeometry(1, 1);
  const geometry = new InstancedBufferGeometry();
  geometry.index = quad.index;
  geometry.setAttribute("position", quad.getAttribute("position"));
  geometry.setAttribute(
    "place",
    new InstancedBufferAttribute(
      new Float32Array(places.flatMap(({ at, width }) => [...at, width])),
      4,
    ),
  );
  geometry.setAttribute(
    "kind",
    new InstancedBufferAttribute(
      new Float32Array(
        places.flatMap(({ shape, flip }) => [rows[shape], flip ? 1 : 0]),
      ),
      2,
    ),
  );
  geometry.instanceCount = places.length;
  return geometry;
}

/**
 * `sun` is the direction in which the look's sun or moon shines, `eye` where the camera rests and `falls` how many metres
 * from there the nearer waterfall is: closer clouds are drawn over it.
 */
export function createClouds(
  { sheet, rows }: SkyFiles["clouds"],
  look: SkyLook,
  sun: Vector3,
  eye: Vector3,
  falls: number,
  time: IUniform<number>,
) {
  const texture = new Texture(sheet);
  texture.format = RedFormat;
  texture.flipY = false;
  texture.unpackAlignment = 1;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.needsUpdate = true;

  // Far ones first, once: every camera looks the same way, so leaning never changes the order.
  const away = ({ at }: CloudPlace) => eye.distanceTo(new Vector3(...at));
  const sorted = [...cloudPlaces].sort((a, b) => away(b) - away(a));
  const { lit, shade, cover, clear, reach } = look.clouds;
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      stops: { value: skyStops(look) },
      sheet: { value: texture },
      rows: { value: Object.keys(rows).length },
      time,
      toSun: { value: sun.clone().normalize().negate() },
      lit: { value: new Vector3(...lit) },
      shade: { value: new Vector3(...shade) },
      cover: { value: cover },
      clear: { value: clear },
      reach: { value: reach },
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
        if (kind.y > 0.5) {
          vAt.x = 1.0 - vAt.x;
          vLeft = 1.0 - vLeft;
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
      varying vec3 vAim;
      varying vec2 vAt;
      varying float vRow;
      varying float vLeft;
      float grey(float column) {
        // The outermost pixels are empty; staying off them keeps the picture next door out.
        float across = clamp(vAt.x, 0.01, 0.99);
        return texture2D(sheet, vec2((column + across) / 3.0, (vRow + 1.0 - vAt.y) / rows)).r;
      }
      void main() {
        float thick = grey(2.0);
        if (thick < 0.004) discard;
        float light = mix(grey(1.0), grey(0.0), vLeft);
        vec3 colour = mix(shade, lit, smoothstep(0.05, 0.85, light * light));
        float away = length(vAim);
        float haze = 1.0 - exp(-max(away - clear, 0.0) / reach);
        // A cloud that the camera flies into thins out instead of being cut.
        float near = smoothstep(6.0, 18.0, away);
        gl_FragColor = vec4(mix(colour, skyColour(vAim / away), haze), thick * cover * near);
      }`,
  });
  const layer = (places: readonly CloudPlace[], order: number) => {
    const mesh = new Mesh(cloudGeometry(places, rows), material);
    mesh.name = "clouds";
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    return mesh;
  };
  const group = new Group();
  // Before everything else one can see through: smoke, glass and lamp light lie in front of them.
  group.add(
    layer(
      sorted.filter((cloud) => away(cloud) >= falls),
      -1,
    ),
  );
  const near = sorted.filter((cloud) => away(cloud) < falls);
  // Over the falls and their mist.
  if (near.length > 0) group.add(layer(near, -0.3));
  return {
    group,
    /** Also shapes the mist of the falls. */
    texture,
    /** The picture; geometry and material go with the rest of the scene. */
    dispose() {
      texture.dispose();
      sheet.close();
    },
  };
}
