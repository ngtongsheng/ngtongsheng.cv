/** What the browser draws itself around the model: the glow round lit lamps and the chimney smoke. */
import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  type IUniform,
  Mesh,
  type Object3D,
  Points,
  ShaderMaterial,
  Vector3,
} from "three";
import type { Manifest } from "./load-scene";

/** The top of the chimney pot, in the model's frame (art/buildings/cafe.py). */
const CHIMNEY = new Vector3(-0.1, 5.6, -2.04);
const PUFFS = 14;
/** Lamp glass parts closer than this belong to one lamp. */
const ONE_LAMP = 0.3;
/** Below this glow the stills show no bloom either. */
const BLOOM_FROM = 3;
const WARM = new Color().setRGB(1, 0.62, 0.3);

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
        float fall = ${glow ? "(0.75 * exp(-26.0 * d * d) + 0.25 * exp(-5.0 * d * d)) * smoothstep(1.0, 0.6, d)" : "smoothstep(1.0, 0.1, d)"};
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
