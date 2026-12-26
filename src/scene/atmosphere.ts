/** The glow round lit lamps, which the browser draws itself around the model. */
import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  type IUniform,
  Mesh,
  type Object3D,
  Points,
  ShaderMaterial,
  Vector3,
} from "three";
import type { Manifest } from "./load-scene";

/** Lamp glass parts closer than this belong to one lamp. */
const ONE_LAMP = 0.3;
/** Below this glow the stills show no bloom either. */
const BLOOM_FROM = 3;
const WARM = new Color().setRGB(1, 0.62, 0.3);

/** Round soft points of light with a size in metres. `aSize` and `aAlpha` are per point. */
function softPoints(geometry: BufferGeometry, viewHeight: IUniform<number>) {
  const uniforms = {
    viewHeight,
    colour: { value: WARM },
    strength: { value: 1 },
  };
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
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
        seen.xyz *= 1.0 - 0.3 / length(seen.xyz);
        gl_Position = projectionMatrix * seen;
        gl_PointSize = aSize * projectionMatrix[1][1] * viewHeight * 0.5 / -seen.z;
      }`,
    fragmentShader: `
      uniform vec3 colour;
      uniform float strength;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float fall = (0.75 * exp(-26.0 * d * d) + 0.25 * exp(-5.0 * d * d)) * smoothstep(1.0, 0.6, d);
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
    const lamps = model.getObjectByName(kind);
    if (!(lamps instanceof Mesh)) continue;
    for (const { middle, reach } of lampSpots(lamps)) {
      places.push(middle.x, middle.y, middle.z);
      sizes.push(0.55 + reach * 5.5);
      alphas.push(Math.min(glows[kind] / 16, 1));
    }
  }
  const geometry = new BufferGeometry()
    .setAttribute("position", new Float32BufferAttribute(places, 3))
    .setAttribute("aSize", new Float32BufferAttribute(sizes, 1))
    .setAttribute("aAlpha", new Float32BufferAttribute(alphas, 1));
  const glow = softPoints(geometry, viewHeight);
  glow.points.renderOrder = 3;
  return glow;
}
