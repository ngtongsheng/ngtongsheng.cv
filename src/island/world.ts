import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  Mesh,
  PerspectiveCamera,
  Points,
  PointsMaterial,
  Scene,
  ShaderMaterial,
  SphereGeometry,
} from "three";
import { boulderGroups, roadEdges } from "./ground-detail";
import { createKit } from "./kit";
import { createPaint, createSoftDot, type Paint } from "./materials";
import type { QualityTier } from "./quality";
import { createRider } from "./rider";
import { createScatter } from "./scatter";
import { createRandom, place, type Random, TAU } from "./shapes";
import { createSurfaceDetail } from "./surface-detail";
import { buildLand, type Claim, coverGround } from "./terrain";
import type { Look } from "./time-of-day";
import { buildVillage, createRecords } from "./village";
import { buildWildlife, createCats, motes } from "./wildlife";
import { yieldToMain } from "./yield-to-main";

const POLLEN = 560;

/** Camera pose for a wide screen; narrower screens pull back, see `distanceFor`. */
export const VIEW = { x: 0, y: 19.5, z: 36, lookY: -3.4 } as const;
const WIDEST_FRAMED_ASPECT = 1.72;

/** How far to pull the camera back so the whole island fits a screen of this aspect ratio. */
export const distanceFor = (aspect: number) =>
  Math.min(2.2, Math.max(1, WIDEST_FRAMED_ASPECT / aspect));

function sky(look: Look) {
  return new Mesh(
    new SphereGeometry(400, 32, 16),
    new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTop: { value: new Color(look.skyTop) },
        uMid: { value: new Color(look.skyMid) },
        uLow: { value: new Color(look.skyLow) },
      },
      vertexShader:
        "varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `varying vec3 vDir; uniform vec3 uTop, uMid, uLow;
        void main(){ float h = normalize(vDir).y;
          vec3 c = h > 0.0 ? mix(uMid, uTop, pow(clamp(h * 2.4, 0.0, 1.0), 0.7)) : mix(uMid, uLow, pow(clamp(-h * 3.0, 0.0, 1.0), 0.6));
          gl_FragColor = vec4(c, 1.0); }`,
    }),
  );
}

/** The sun by day and the moon at night. */
function sunlight(scene: Scene, look: Look, shadowMapSize: number) {
  const reach = 27;
  const sun = new DirectionalLight(look.sun, look.sunIntensity);
  sun.position.set(...look.sunPosition);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(shadowMapSize);
  Object.assign(sun.shadow.camera, {
    left: -reach,
    right: reach,
    top: reach,
    bottom: -reach,
    near: 1,
    far: 90,
  });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.04;
  sun.shadow.radius = 4;
  scene.add(sun);
  return sun;
}

const STARS = 900;

/** Points on the upper sky, inside the sky dome and out of the fog. */
function stars(random: Random, opacity: number) {
  const positions = new Float32Array(STARS * 3);
  for (let i = 0; i < STARS; i++) {
    const a = random.next() * TAU;
    // Uniform over the cap above about 5 degrees, where the island never hides them.
    const y = 0.08 + random.next() * 0.92;
    const r = Math.sqrt(1 - y * y);
    positions.set(
      [Math.cos(a) * r * 300, y * 300, Math.sin(a) * r * 300],
      i * 3,
    );
  }
  return new Points(
    new BufferGeometry().setAttribute(
      "position",
      new BufferAttribute(positions, 3),
    ),
    new PointsMaterial({
      color: 0xfff6e8,
      size: 3.6,
      map: createSoftDot(),
      transparent: true,
      opacity,
      blending: AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  );
}

function clouds(scene: Scene, paint: Paint, random: Random) {
  const bank = new Group();
  scene.add(bank);
  const fluff = paint.toon(0xfff1ea);
  for (let i = 0; i < 16; i++) {
    const cloud = new Group();
    const a = random.next() * TAU;
    const r = 16 + random.next() * 24;
    cloud.position.set(
      Math.cos(a) * r,
      -17 - random.next() * 6,
      Math.sin(a) * r,
    );
    cloud.scale.setScalar(1.3 + random.next() * 1.6);
    bank.add(cloud);
    for (let j = 0; j < 4; j++) {
      place(
        new IcosahedronGeometry(0.75 + random.next() * 0.6, 4),
        fluff,
        cloud,
        (j - 1.5) * 1.05,
        random.next() * 0.5,
        (random.next() - 0.5) * 1.2,
        false,
      );
    }
  }
  return bank;
}

export interface World {
  scene: Scene;
  camera: PerspectiveCamera;
  /** Shadow resolution, foliage share and surface detail for a quality tier. */
  applyTier(tier: QualityTier): void;
  setCafeSign(text: string | null): void;
  /** `energy` runs 0 to 1 while an answer streams: faster rider and records, brighter lanterns. */
  update(time: number, delta: number, energy: number): void;
  /** Frees what the scene traversal cannot reach, such as the shared paint atlas. */
  dispose(): void;
}

/**
 * Builds the island in chunks that yield between the heavy stages, so the page keeps taking
 * input while it builds. Rejects with the signal's reason once aborted.
 */
export async function buildWorld(
  random: Random,
  tier: QualityTier,
  look: Look,
  signal?: AbortSignal,
): Promise<World> {
  const scene = new Scene();
  scene.fog = new Fog(look.fog, 70, 190);
  scene.add(sky(look));
  // A touch less fill and more sun than the prototype, so bevels, grain and shingles catch light.
  scene.add(
    new HemisphereLight(
      look.hemisphereSky,
      look.hemisphereGround,
      look.hemisphereIntensity,
    ),
  );
  const sun = sunlight(scene, look, tier.shadowMapSize);

  const world = new Group();
  scene.add(world);
  const detail = createSurfaceDetail(tier.textureSize, 4242);
  await yieldToMain(signal);
  const paint = createPaint(detail);
  const scatter = createScatter();
  const claims: Claim[] = [];
  const cats = createCats(paint);
  const records = createRecords(paint);

  const land = buildLand(world, paint, random, scatter);
  await yieldToMain(signal);
  const kit = createKit(world);
  const village = buildVillage(
    world,
    paint,
    random,
    scatter,
    kit,
    claims,
    cats,
    records,
  );
  await yieldToMain(signal);
  const wildlife = buildWildlife(world, scene, paint, random, claims, cats);
  const rider = createRider(world, paint, cats, records);
  coverGround(claims, random, scatter);
  roadEdges(scatter);
  boulderGroups(claims, scatter);
  land.shadeContacts(claims);
  await yieldToMain(signal);
  const scattered = scatter.build(world, paint);
  await yieldToMain(signal);
  const kitted = kit.build(paint);
  await yieldToMain(signal);

  const bank = clouds(scene, paint, random);
  const pollen = motes(random, POLLEN, 24, 16, 0xffe9b0, 0.2);
  pollen.position.y = 5;
  scene.add(pollen);
  // A separate random keeps the island's own layout identical at every hour.
  if (look.stars > 0) scene.add(stars(createRandom(7), look.stars));

  const lanterns = [paint.colours.warmGlow, scattered.glow].map((material) => ({
    material,
    base: material.color.clone().multiplyScalar(look.glow),
  }));

  return {
    scene,
    camera: new PerspectiveCamera(34, 1, 1, 900),
    applyTier({ shadowMapSize, foliage, surfaceDetail, fineDetail }) {
      scattered.setFoliage(foliage);
      scattered.setFineDetail(fineDetail);
      kitted.setFineDetail(fineDetail);
      pollen.geometry.setDrawRange(0, Math.round(POLLEN * foliage));
      detail.on.value = surfaceDetail ? 1 : 0;
      if (sun.shadow.mapSize.x === shadowMapSize) return;
      sun.shadow.mapSize.setScalar(shadowMapSize);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    },
    setCafeSign: village.setCafeSign,
    update(time, delta, energy) {
      world.rotation.y -= 0.05 * delta;
      bank.rotation.y -= 0.02 * delta;
      pollen.rotation.y += 0.015 * delta;
      rider.ride(time, delta, 1 + 0.8 * energy);
      records.spin(delta * (1 + 2 * energy));
      for (const { material, base } of lanterns)
        material.color.copy(base).multiplyScalar(1 + 0.9 * energy);
      land.animate(time, delta);
      village.animate(time, delta);
      wildlife(time, delta);
      cats.wag(time);
    },
    dispose() {
      detail.atlas.dispose();
    },
  };
}
