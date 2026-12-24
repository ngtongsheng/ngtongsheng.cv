/** The rider and the cats: lit live from the manifest, moving a little, with a soft shadow on what is baked. */
import {
  Color,
  DirectionalLight,
  DoubleSide,
  Group,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  PointLight,
  ShadowMaterial,
  type Texture,
  Vector3,
} from "three";
import { multiplied } from "./baked-materials";
import type { Manifest } from "./load-scene";
import { meshNamed, nodeNamed } from "./static-parts";

const RIDE_ALONG = [
  "rider-scooter",
  "rider-body",
  "rider-head",
  "rider-scarf",
  "rider-cat",
  "rider-flowers",
];
const WHEELS = ["rider-wheel-front", "rider-wheel-rear", "rider-wheel-sidecar"];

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

function lampsOf(manifest: Manifest, around: Vector3) {
  const group = new Group();
  const points: { light: PointLight; strength: number }[] = [];
  let key: DirectionalLight | PointLight | null = null;
  for (const row of manifest.lights) {
    const colour = new Color().setRGB(...row.color);
    let light: DirectionalLight | PointLight;
    if (row.type === "directional") {
      light = new DirectionalLight(colour, row.intensity);
      const travel = new Vector3(...row.direction).normalize();
      light.target.position.copy(around);
      light.position.copy(around).addScaledVector(travel, -12);
      group.add(light.target);
    } else {
      light = new PointLight(colour, row.intensity);
      light.position.set(...row.position);
      points.push({ light, strength: row.intensity });
    }
    group.add(light);
    if (row.castShadow && row.name === manifest.shadow.light) key = light;
  }
  if (!key) throw new Error("The manifest names no light for the shadows");
  return { group, points, key };
}

export interface Movers {
  /** The lights and the shadow overlays go into the scene beside the model. */
  lights: Group;
  setShadowSize(size: number): void;
  /** Frees the shadow map; geometry and materials go with the rest of the scene. */
  dispose(): void;
  update(time: number, delta: number, energy: number): void;
}

export function createMovers(
  model: Object3D,
  manifest: Manifest,
  colours: Texture,
): Movers {
  const rider = nodeNamed(model, "rider");
  const cafeCat = nodeNamed(model, "cafe-cat");
  const headlight = manifest.glows["glow-headlight"];
  paint(rider, colours, headlight, true);
  // The cafe cat casts nothing: the table under it is baked and blocks no live light, so the
  // cat's shadow would land on the ground beneath.
  paint(cafeCat, colours, headlight, false);

  model.updateMatrixWorld(true);
  const { group, points, key } = lampsOf(
    manifest,
    rider.getWorldPosition(new Vector3()),
  );

  key.castShadow = true;
  key.shadow.radius = 5;
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.05;
  if (key instanceof DirectionalLight) {
    const camera = key.shadow.camera;
    camera.left = camera.bottom = -2.5;
    camera.right = camera.top = 2.5;
    camera.near = 1;
    camera.far = 30;
  } else {
    key.shadow.camera.near = 0.1;
    key.shadow.camera.far = 20;
  }

  // The same surfaces drawn once more, multiplying in the shadow colour where a mover blocks
  // the key light. Only movers cast, because everything still already has its shadows baked.
  const shade = new ShadowMaterial({
    ...multiplied,
    color: new Color().setRGB(...manifest.shadow.tint),
    opacity: 1,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });
  for (const name of ["ground", "solid"]) {
    const surface = meshNamed(model, name);
    const overlay = new Mesh(surface.geometry, shade);
    overlay.receiveShadow = true;
    overlay.renderOrder = 1;
    surface.add(overlay);
  }

  const body = RIDE_ALONG.map((name) => {
    const part = nodeNamed(model, name);
    return { part, rest: part.position.y };
  });
  const wheels = WHEELS.map((name) => nodeNamed(model, name));
  const head = nodeNamed(model, "rider-head");
  const scarf = nodeNamed(model, "rider-scarf");
  const headTurn = head.rotation.y;
  const scarfTurn = scarf.rotation.y;
  const catRest = cafeCat.scale.y;
  let idle = 0;

  return {
    lights: group,
    setShadowSize(size) {
      if (key.shadow.mapSize.x === size) return;
      key.shadow.mapSize.set(size, size);
      key.shadow.map?.dispose();
      key.shadow.map = null;
    },
    dispose() {
      key.dispose();
    },
    update(time, delta, energy) {
      // The engine idles; while an answer streams it revs and the wheels turn.
      idle += delta * (7 + energy * 12);
      const lift = Math.sin(idle) * (0.003 + energy * 0.004);
      for (const { part, rest } of body) part.position.y = rest + lift;
      for (const wheel of wheels) wheel.rotateX(delta * energy * 7);
      head.rotation.y = headTurn + Math.sin(time * 0.5) * 0.06;
      scarf.rotation.y =
        scarfTurn + Math.sin(time * (2.3 + energy * 2)) * 0.035;
      // The napping cat breathes.
      cafeCat.scale.y = catRest * (1 + Math.sin(time * 1.5) * 0.018);
      for (const { light, strength } of points)
        light.intensity = strength * (1 + energy * 0.4);
    },
  };
}
