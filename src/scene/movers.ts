/** The rider and the cafe cat: lit live from the manifest and the street lamps, with a soft shadow on what is baked. */
import {
  Color,
  DirectionalLight,
  DoubleSide,
  Group,
  Material,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  PointLight,
  Quaternion,
  ShadowMaterial,
  type Texture,
  Vector3,
} from "three";
import { multiplied } from "./baked-materials";
import { createBlobShadows, type Patch } from "./characters/blob-shadows";
import type { ClosedPath } from "./characters/closed-path";
import { createLampPool, type Lamp } from "./characters/lamp-pool";
import { lookHabits } from "./characters/look-habits";
import { moonlit } from "./characters/moonlight";
import { createRide } from "./characters/ride";
import { eased, type RigPose } from "./characters/rider-rig";
import { createRiderShade } from "./characters/rider-shade";
import type { Manifest } from "./load-scene";
import { nodeNamed } from "./static-parts";

/** Half the width of the sun's shadow box, which moves with the rider. */
const BOX = 2.5;
/** Metres from the sun to the rider, and how high the rider reaches at most, slopes included. */
const SUN_AWAY = 12;
const TALLEST = 2.4;
/** Metres from the shadow lamp over which its shadow fades out and the soft patch fades in, a little sooner. */
const SHADOW_OUT = { from: 4, to: 8.5 };
const PATCH_IN = { from: 2.9, to: 5.5 };
/** How quickly shade comes over him and goes, per second. */
const SHADING = 7;
/** Under the rig hardly any light arrives, from the lamp or from elsewhere: this share of the shadow colour. */
const UNDERNEATH = 0.2;
/** In the rider's own frame: one wide patch under the whole rig and a dark spot where each wheel stands. */
const PATCHES: Patch[] = [
  { at: [-0.42, -0.05], size: [1.15, 1.45], strength: 0.85 },
  { at: [0, 0.74], size: [0.16, 0.34], strength: 0.8 },
  { at: [0, -0.56], size: [0.16, 0.34], strength: 0.8 },
  { at: [-1, -0.1], size: [0.16, 0.34], strength: 0.8 },
].map(({ at: [x = 0, z = 0], size: [wide = 0, long = 0], strength }) => ({
  at: new Vector3(x, 0.008, z),
  size: [wide, long],
  turn: 0,
  strength,
}));

/** Node names of the baked surfaces in every exported model (art/export.py). */
const GROUNDS = ["ground", "solid"];

function paint(
  mover: Object3D,
  colours: Texture,
  headlight: number,
  casts: boolean,
) {
  mover.traverse((object) => {
    if (!(object instanceof Mesh && object.material instanceof Material))
      return;
    const { material } = object;
    if (material.name === "glass") {
      // The scooter's little windscreen: a faint pane that mostly reflects.
      if (material instanceof MeshStandardMaterial) material.depthWrite = false;
      return;
    }
    object.castShadow = casts;
    if (material.name === "glow-headlight") {
      if (material instanceof MeshBasicMaterial)
        material.color.multiplyScalar(headlight);
      return;
    }
    if (!(material instanceof MeshStandardMaterial)) return;
    object.receiveShadow = true;
    // Flowers carry vertex colours; everything else is in the movers picture.
    if (object.geometry.hasAttribute("uv")) material.map = colours;
    else material.side = DoubleSide;
  });
}

/** What the corner's own street lamp is called in the manifest. It is missing while the lamps are off. */
const STREET_LAMP = "street-light";
/** A glass this near the corner's street lamp is that lamp's own. */
const SAME_LAMP = 0.5;

function lampsOf(manifest: Manifest, streetLamps: readonly Vector3[]) {
  const group = new Group();
  const lamps: Lamp[] = [];
  let key: DirectionalLight | PointLight | null = null;
  for (const row of manifest.lights) {
    const colour = new Color().setRGB(...row.color);
    const isKey = row.castShadow && row.name === manifest.shadow.light;
    if (row.type === "directional") {
      const light = new DirectionalLight(colour, row.intensity);
      light.position
        .set(...row.direction)
        .normalize()
        .multiplyScalar(-SUN_AWAY);
      group.add(light, light.target);
      if (isKey) key = light;
    } else if (isKey) {
      key = new PointLight(colour, row.intensity);
      key.position.set(...row.position);
      group.add(key);
    } else
      lamps.push({
        position: new Vector3(...row.position),
        colour,
        strength: row.intensity,
      });
  }
  if (!key) throw new Error("The manifest names no light for the shadows");
  // The other lamps along the road burn like the corner's.
  const street = manifest.lights.find(({ name }) => name === STREET_LAMP);
  if (street?.type === "point") {
    const own = new Vector3(...street.position);
    const colour = new Color().setRGB(...street.color);
    for (const position of streetLamps)
      if (position.distanceTo(own) > SAME_LAMP)
        lamps.push({ position, colour, strength: street.intensity });
  }
  return { group, lamps, key };
}

/** Keeps the sun's shadow box round a point, in whole shadow-map pixels so that shadow edges do not crawl. */
function followWithSun(sun: DirectionalLight) {
  const offset = sun.position.clone().sub(sun.target.position);
  const facing = new Quaternion().setFromRotationMatrix(
    new Matrix4().lookAt(offset, new Vector3(), sun.up),
  );
  const back = facing.clone().invert();
  return (point: Vector3) => {
    const pixel = (2 * BOX) / sun.shadow.mapSize.x;
    const { target } = sun;
    target.position.copy(point).applyQuaternion(back);
    target.position.x = Math.round(target.position.x / pixel) * pixel;
    target.position.y = Math.round(target.position.y / pixel) * pixel;
    target.position.applyQuaternion(facing);
    sun.position.copy(target.position).add(offset);
  };
}

/** Out of the shadow lamp's reach the rider gets a soft patch instead of a shadow that would stretch for ever. */
function fadeWithLamp(
  lamp: PointLight,
  rider: Object3D,
  shade: ShadowMaterial,
  manifest: Manifest,
) {
  const fade = { value: 0 };
  const [red, green, blue] = manifest.shadow.tint;
  const patch = createBlobShadows(
    PATCHES,
    [red * UNDERNEATH, green * UNDERNEATH, blue * UNDERNEATH],
    fade,
  );
  rider.add(patch);
  return (point: Vector3) => {
    const away = Math.hypot(
      point.x - lamp.position.x,
      point.z - lamp.position.z,
    );
    shade.opacity =
      1 - MathUtils.smoothstep(away, SHADOW_OUT.from, SHADOW_OUT.to);
    fade.value = MathUtils.smoothstep(away, PATCH_IN.from, PATCH_IN.to);
  };
}

export interface Movers {
  /** The lights go into the scene beside the model. */
  lights: Group;
  /** The baked meshes under `model` that are called ground or solid show the rider's shadow from now on. */
  shade(model: Object3D): void;
  setShadowSize(size: number): void;
  /** Frees the shadow map; geometry and materials go with the rest of the scene. */
  dispose(): void;
  /** Where the rider was shown last. */
  readonly riderPose: Readonly<RigPose>;
  /** From now on his sun is dimmed where `sunAt` says that the island stands in its way. */
  shadeBy(sunAt: (x: number, z: number) => number): void;
  /**
   * `focus` is what the camera looks at: the lamps round it stay lit. The rider rides his lap unless `driven` says where
   * he is instead, and takes `rush` of the extra speed of a streaming answer.
   */
  update(
    time: number,
    delta: number,
    energy: number,
    focus: Vector3,
    driven: RigPose | null,
    rush: number,
  ): void;
}

export interface MoversOptions {
  model: Object3D;
  manifest: Manifest;
  colours: Texture;
  road: ClosedPath;
  /** Nobody leans into a bend that the visitor drives. */
  reducedMotion: boolean;
  /** Where the glasses of the lamps along the road hang. */
  streetLamps: readonly Vector3[];
}

export function createMovers({
  model,
  manifest,
  colours,
  road,
  streetLamps,
  reducedMotion,
}: MoversOptions): Movers {
  const rider = nodeNamed(model, "rider");
  const cafeCat = nodeNamed(model, "cafe-cat");
  const headlight = manifest.glows["glow-headlight"];
  const riderShade = createRiderShade(rider);
  paint(rider, colours, headlight, true);
  // The cafe cat casts nothing: the table under it is baked and blocks no live light, so the
  // cat's shadow would land on the ground beneath.
  paint(cafeCat, colours, headlight, false);
  if (lookHabits[manifest.look].moonlit) moonlit(rider, cafeCat);

  const { group, lamps, key } = lampsOf(manifest, streetLamps);
  const pool = createLampPool(lamps);
  group.add(pool.lights);

  key.castShadow = true;
  key.shadow.radius = 5;
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.05;
  if (key instanceof DirectionalLight) {
    const camera = key.shadow.camera;
    camera.left = camera.bottom = -BOX;
    camera.right = camera.top = BOX;
    camera.near = 1;
    // As far as the shadow needs to reach the road. Any farther it goes through the island and shows on the rock below.
    const steep = key.position.y / SUN_AWAY;
    camera.far = SUN_AWAY + TALLEST / steep;
  } else {
    key.shadow.camera.near = 0.1;
    key.shadow.camera.far = 20;
  }

  // A shaded surface is drawn once more, multiplying in the shadow colour where a mover blocks
  // the key light. Only movers cast, because everything still already has its shadows baked.
  const shade = new ShadowMaterial({
    ...multiplied,
    color: new Color().setRGB(...manifest.shadow.tint),
    opacity: 1,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });
  const lampStrength = key.intensity;
  const ride = createRide(rider, road);
  let onLap = true;
  const catRest = cafeCat.scale.y;
  let sunAt: ((x: number, z: number) => number) | null = null;
  let sunlit = 1;
  const follow =
    key instanceof DirectionalLight
      ? followWithSun(key)
      : fadeWithLamp(key, rider, shade, manifest);

  return {
    lights: group,
    shade(model) {
      for (const name of GROUNDS) {
        const surface = model.getObjectByName(name);
        if (!(surface instanceof Mesh)) continue;
        const overlay = new Mesh(surface.geometry, shade);
        overlay.receiveShadow = true;
        overlay.renderOrder = 1;
        surface.add(overlay);
      }
    },
    setShadowSize(size) {
      if (key.shadow.mapSize.x === size) return;
      key.shadow.mapSize.set(size, size);
      key.shadow.map?.dispose();
      key.shadow.map = null;
    },
    dispose() {
      key.dispose();
    },
    get riderPose() {
      return ride.rig.pose;
    },
    shadeBy(next) {
      sunAt = next;
    },
    update(time, delta, energy, focus, driven, rush) {
      if (driven)
        ride.rig.show(driven, time, delta, energy, !reducedMotion, true);
      else {
        if (!onLap) ride.rejoin();
        ride.update(time, delta, energy, rush);
      }
      onLap = !driven;
      follow(rider.position);
      const open = sunAt?.(rider.position.x, rider.position.z) ?? 1;
      sunlit += (open - sunlit) * eased(delta, SHADING);
      riderShade.set(sunlit);
      // A shadow that the sun casts goes with it. The lamp's, by night, stays.
      if (key instanceof DirectionalLight) shade.opacity = sunlit;
      // The napping cat breathes.
      cafeCat.scale.y = catRest * (1 + Math.sin(time * 1.5) * 0.018);
      const lift = 1 + energy * 0.4;
      pool.update(delta, [rider.position, focus], lift);
      if (key instanceof PointLight) key.intensity = lampStrength * lift;
    },
  };
}
