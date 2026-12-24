/** What the browser draws itself around the model: the sky, the glow round lit lamps and the chimney smoke. */
import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  type IUniform,
  Matrix4,
  Mesh,
  type Object3D,
  type PerspectiveCamera,
  Points,
  ShaderMaterial,
  Vector3,
  Vector4,
} from "three";
import type { Manifest } from "./load-scene";
import { meshNamed } from "./static-parts";

/** The top of the chimney pot, in the model's frame (art/buildings/cafe.py). */
const CHIMNEY = new Vector3(-0.1, 5.6, -2.04);
const PUFFS = 14;
/** Lamp glass parts closer than this belong to one lamp. */
const ONE_LAMP = 0.3;
/** Below this glow the stills show no bloom either. */
const BLOOM_FROM = 3;
const WARM = new Color().setRGB(1, 0.62, 0.3);

export function createSky(sky: Manifest["sky"]) {
  const stops = Array.from({ length: 8 }, (_, i) => {
    const row = sky.stops[Math.min(i, sky.stops.length - 1)] ?? [0, 0, 0, 0];
    return new Vector4(...row);
  });
  const geometry = new BufferGeometry().setAttribute(
    "position",
    new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
  );
  const uniforms = {
    stops: { value: stops },
    stars: { value: sky.stars ? 1 : 0 },
    unproject: { value: new Matrix4() },
    turn: { value: new Matrix4() },
  };
  const material = new ShaderMaterial({
    depthWrite: false,
    depthTest: false,
    uniforms,
    vertexShader: `
      uniform mat4 unproject;
      uniform mat4 turn;
      varying vec3 vAim;
      void main() {
        vAim = (turn * vec4((unproject * vec4(position.xy, 1.0, 1.0)).xyz, 0.0)).xyz;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }`,
    fragmentShader: `
      uniform vec4 stops[8];
      uniform float stars;
      varying vec3 vAim;
      vec3 hash(vec3 p) {
        p = fract(p * vec3(0.1031, 0.1030, 0.0973));
        p += dot(p, p.yxz + 33.33);
        return fract((p.xxy + p.yxx) * p.zyx);
      }
      void main() {
        vec3 aim = normalize(vAim);
        vec3 colour = stops[0].yzw;
        for (int i = 1; i < 8; i++) {
          float gap = max(stops[i].x - stops[i - 1].x, 1e-4);
          colour = mix(colour, stops[i].yzw, clamp((aim.y - stops[i - 1].x) / gap, 0.0, 1.0));
        }
        vec3 cell = aim * 130.0;
        float far = distance(fract(cell), 0.15 + 0.7 * hash(floor(cell)));
        colour += stars * 0.6 * clamp(1.0 - far / 0.085, 0.0, 1.0);
        gl_FragColor = vec4(colour, 1.0);
      }`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return {
    mesh,
    follow(camera: PerspectiveCamera) {
      uniforms.unproject.value.copy(camera.projectionMatrixInverse);
      uniforms.turn.value.copy(camera.matrixWorld);
    },
  };
}

/** Round soft points with a size in metres. \`aSize\` and \`aAlpha\` are per point. */
function softPoints(
  geometry: BufferGeometry,
  viewHeight: IUniform<number>,
  colour: Color,
  { glow }: { glow: boolean },
) {
  const uniforms = {
    viewHeight,
    colour: { value: colour },
    strength: { value: 1 },
  };
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    ...(glow ? { blending: AdditiveBlending } : {}),
    uniforms,
    vertexShader: `
      uniform float viewHeight;
      attribute float aSize;
      attribute float aAlpha;
      varying float vAlpha;
      void main() {
        vAlpha = aAlpha;
        vec4 seen = modelViewMatrix * vec4(position, 1.0);
        // A glow is drawn a little toward the eye, so its own lamp does not cut it in half.
        ${glow ? "seen.xyz *= 1.0 - 0.3 / length(seen.xyz);" : ""}
        gl_Position = projectionMatrix * seen;
        gl_PointSize = aSize * projectionMatrix[1][1] * viewHeight * 0.5 / -seen.z;
      }`,
    fragmentShader: `
      uniform vec3 colour;
      uniform float strength;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float fall = ${glow ? "exp(-5.0 * d * d) - exp(-5.0)" : "smoothstep(1.0, 0.1, d)"};
        gl_FragColor = vec4(colour, max(fall, 0.0) * vAlpha * strength);
      }`,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  return { points, strength: uniforms.strength };
}

/** One entry per lamp: its middle and how far its glass reaches from there. */
function lampSpots(mesh: Mesh) {
  const position = mesh.geometry.getAttribute("position");
  const spots: { seed: Vector3; sum: Vector3; count: number; reach: number }[] =
    [];
  const point = new Vector3();
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
    let spot = spots.find((near) => near.seed.distanceTo(point) < ONE_LAMP);
    if (!spot) {
      spot = { seed: point.clone(), sum: new Vector3(), count: 0, reach: 0 };
      spots.push(spot);
    }
    spot.sum.add(point);
    spot.count += 1;
    spot.reach = Math.max(spot.reach, spot.seed.distanceTo(point));
  }
  return spots.map(({ sum, count, reach }) => ({
    middle: sum.divideScalar(count),
    reach,
  }));
}

export function createLampGlows(
  model: Object3D,
  glows: Manifest["glows"],
  viewHeight: IUniform<number>,
) {
  model.updateMatrixWorld(true);
  const places: number[] = [];
  const sizes: number[] = [];
  const alphas: number[] = [];
  for (const kind of ["glow-lamp", "glow-string", "glow-room"] as const) {
    if (glows[kind] < BLOOM_FROM) continue;
    for (const { middle, reach } of lampSpots(meshNamed(model, kind))) {
      places.push(middle.x, middle.y, middle.z);
      sizes.push(0.24 + reach * 2.4);
      alphas.push(Math.min(glows[kind] / 16, 1));
    }
  }
  const geometry = new BufferGeometry()
    .setAttribute("position", new Float32BufferAttribute(places, 3))
    .setAttribute("aSize", new Float32BufferAttribute(sizes, 1))
    .setAttribute("aAlpha", new Float32BufferAttribute(alphas, 1));
  const glow = softPoints(geometry, viewHeight, WARM.clone(), { glow: true });
  glow.points.renderOrder = 3;
  return glow;
}

/** A thin plume that climbs, widens, leans with the wind and fades. */
export function createSmoke(light: Color, viewHeight: IUniform<number>) {
  const position = new Float32BufferAttribute(new Float32Array(PUFFS * 3), 3);
  const size = new Float32BufferAttribute(new Float32Array(PUFFS), 1);
  const alpha = new Float32BufferAttribute(new Float32Array(PUFFS), 1);
  const geometry = new BufferGeometry()
    .setAttribute("position", position)
    .setAttribute("aSize", size)
    .setAttribute("aAlpha", alpha);
  // Thicker than one cloud lump catches the light, so a little brighter.
  const smoke = softPoints(
    geometry,
    viewHeight,
    light.clone().multiplyScalar(1.5),
    {
      glow: false,
    },
  );
  smoke.points.renderOrder = 2;
  const group = new Group().add(smoke.points);
  return {
    group,
    update(time: number) {
      for (let i = 0; i < PUFFS; i++) {
        const age = (time * 0.09 + i / PUFFS) % 1;
        const climbed = age * 2.4;
        position.setXYZ(
          i,
          CHIMNEY.x +
            0.22 * climbed ** 1.6 +
            0.09 * Math.sin(climbed * 3.4 - time),
          CHIMNEY.y + climbed,
          CHIMNEY.z,
        );
        size.setX(i, 0.24 + climbed * 0.3);
        alpha.setX(i, 0.45 * (1 - age) * Math.min(age * 8, 1));
      }
      position.needsUpdate = true;
      size.needsUpdate = true;
      alpha.needsUpdate = true;
    },
  };
}
