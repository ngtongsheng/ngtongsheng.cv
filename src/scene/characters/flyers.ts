/** What flies: the birds in their loose V, the butterflies round the flowers and the delivery drone. */
import {
  AdditiveBlending,
  CircleGeometry,
  Color,
  Group,
  InstancedMesh,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  Vector3,
} from "three";
import type { Manifest } from "../load-scene";
import { nodeNamed } from "../static-parts";
import { createBlobShadows, layPatch, type Patch } from "./blob-shadows";
import type { Cast } from "./cast";
import { type ClosedPath, createClosedPath } from "./closed-path";
import { createFlock, type Flock } from "./flock";
import type { CastList } from "./load-characters";
import { lookHabits } from "./look-habits";

type Look = Pick<Manifest, "look" | "shadow">;

/** Seconds after the characters arrive when the birds cross the sky behind the cafe and the drone drops by it. */
const BIRDS_DUE = 12;
const DRONE_DUE = 10;
/** Metres between one bird of the V and the next, along the flight and across it. */
const BEHIND = 0.95;
const BESIDE = 0.8;
const BIRD_SIZE = 1.7;
const BUTTERFLY_SIZE = 1.15;
/** The drone is this much slower at the cafe, and as much faster on the far side, than on average. */
const DAWDLE = 0.72;
const CYAN = "#7fe8ff";
const UP = new Vector3(0, 1, 0);

const turn = new Quaternion();
const place = new Vector3();
const size = new Vector3();
const root = new Matrix4();
const hinge = new Matrix4();
const part = new Matrix4();
const step = new Matrix4();

/** Heading about the up axis, then nose down by `pitch`, then rolled by `roll`. */
function framed(
  out: Matrix4,
  at: Vector3,
  heading: number,
  pitch: number,
  roll: number,
  scale: number,
): Matrix4 {
  turn.setFromAxisAngle(UP, heading);
  out.compose(at, turn, size.setScalar(scale));
  return out
    .multiply(step.makeRotationX(pitch))
    .multiply(step.makeRotationZ(roll));
}

/** Both wings of one animal. The left one is the right one turned half round, so no copy is mirrored. */
function putWings(
  wings: { put(frame: Matrix4): void }[],
  body: Matrix4,
  shoulder: Vector3,
  raised: number,
): void {
  for (const [i, wing] of wings.entries()) {
    const side = i === 0 ? 1 : -1;
    hinge
      .makeRotationZ(side > 0 ? raised : Math.PI - raised)
      .setPosition(side * shoulder.x, shoulder.y, shoulder.z);
    wing.put(part.multiplyMatrices(body, hinge));
  }
}

/** Where bird `index` of the V is when the leader has flown `distance` metres. Bird 0 leads. */
export function birdPlace(path: ClosedPath, index: number, distance: number) {
  const row = Math.ceil(index / 2);
  const side = index % 2 ? 1 : -1;
  const spot = path.at(distance - row * BEHIND);
  spot.position.x += Math.cos(spot.heading) * side * row * BESIDE;
  spot.position.z -= Math.sin(spot.heading) * side * row * BESIDE;
  // One arm a little higher than the other: seen from the side, a flat V is only a line.
  spot.position.y += side * row * 0.32;
  return spot;
}

function createBirds(
  flock: Flock,
  shoulder: Vector3,
  { count, speed, path }: CastList["birds"],
) {
  const route = createClosedPath(path);
  const birds = Array.from({ length: count }, () => ({
    body: flock.copy("bird-body"),
    wings: [flock.copy("bird-wing"), flock.copy("bird-wing")],
  }));
  return (time: number) => {
    for (const [i, bird] of birds.entries()) {
      const { position, heading, slope, bend } = birdPlace(
        route,
        i,
        speed * (time - BIRDS_DUE),
      );
      // A few seconds of flapping, then a glide with the wings a little up.
      const flapping = MathUtils.smoothstep(
        Math.sin(time * 0.9 + i * 0.6),
        -0.35,
        0.25,
      );
      const beat = Math.sin(time * 9 + i * 0.9);
      const raised = MathUtils.lerp(0.3, 0.12 + beat * 0.75, flapping);
      position.y += Math.sin(time * 1.3 + i) * 0.08 - beat * flapping * 0.04;
      framed(
        root,
        position,
        heading,
        -Math.atan(slope),
        MathUtils.clamp(-bend * 6, -0.5, 0.5),
        BIRD_SIZE,
      );
      bird.body.put(root);
      putWings(bird.wings, root, shoulder, raised);
    }
  };
}

/** A lazy figure round a haunt among the flowers. `i` sets each butterfly apart. */
export function flutter(
  home: Vector3,
  i: number,
  time: number,
  out: Vector3,
): Vector3 {
  const phase = i * 2.4;
  const pace = 0.8 + ((i * 0.37) % 0.5);
  return out.set(
    home.x + Math.sin(time * 0.55 * pace + phase) * 0.75,
    home.y +
      0.72 +
      Math.sin(time * 1.9 + phase) * 0.14 +
      Math.sin(time * 0.37 + phase * 2) * 0.24,
    home.z + Math.cos(time * 0.43 * pace + phase * 2) * 0.75,
  );
}

function createButterflies(
  flock: Flock,
  rootPlace: Vector3,
  { colours, haunts }: CastList["butterflies"],
) {
  const butterflies = haunts
    .flatMap(({ at, count }) =>
      // Those that share a haunt start apart.
      Array.from({ length: count }, (_, k) =>
        new Vector3(...at).add(
          place
            .set(Math.cos(k * 2.4), 0, Math.sin(k * 2.4))
            .multiplyScalar(k * 0.35),
        ),
      ),
    )
    .map((home, i) => {
      const colour = colours[i % colours.length];
      return {
        home,
        body: flock.copy("butterfly-body"),
        wings: [
          flock.copy("butterfly-wing", colour),
          flock.copy("butterfly-wing", colour),
        ],
      };
    });
  const here = new Vector3();
  const soon = new Vector3();

  return (time: number) => {
    for (const [i, butterfly] of butterflies.entries()) {
      flutter(butterfly.home, i, time, here);
      flutter(butterfly.home, i, time + 0.2, soon);
      // Quick beats, mostly raised: a wing seen edge on is only a line.
      const raised = 0.62 + Math.sin(time * 13 + i * 1.7) * 0.62;
      here.y -= Math.sin(time * 13 + i * 1.7) * 0.025;
      framed(
        root,
        here,
        Math.atan2(soon.x - here.x, soon.z - here.z),
        -0.25,
        0,
        BUTTERFLY_SIZE,
      );
      butterfly.body.put(root);
      putWings(butterfly.wings, root, rootPlace, raised);
    }
  };
}

/** How far along its line the drone is. It dawdles round distance 0, where the cafe is. */
export function droneDistance(
  length: number,
  speed: number,
  time: number,
): number {
  const lap = length / speed;
  const share = (time - DRONE_DUE) / lap;
  return (
    length * (share - (DAWDLE / (2 * Math.PI)) * Math.sin(2 * Math.PI * share))
  );
}

/** A soft ring of light that always faces the eye. */
function createHalo(strength: number): Mesh {
  const halo = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: {
        colour: { value: new Color(CYAN) },
        strength: { value: strength },
      },
      vertexShader: `
        varying vec2 vPlace;
        void main() {
          vPlace = position.xy;
          vec4 seen = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          // A little toward the eye, so the drone does not cut its own glow in half.
          seen.xyz *= 1.0 - 0.12 / length(seen.xyz);
          gl_Position = projectionMatrix * (seen + vec4(position.xy * 0.38, 0.0, 0.0));
        }`,
      fragmentShader: `
        uniform vec3 colour;
        uniform float strength;
        varying vec2 vPlace;
        void main() {
          float d = length(vPlace);
          float fall = (0.7 * exp(-22.0 * d * d) + 0.3 * exp(-4.0 * d * d)) * smoothstep(1.0, 0.6, d);
          gl_FragColor = vec4(colour, fall * strength);
        }`,
    }),
  );
  halo.name = "drone-halo";
  halo.frustumCulled = false;
  halo.renderOrder = 3;
  return halo;
}

/** The blur of the four spinning rotors. */
function createRotorDiscs(): InstancedMesh {
  const discs = new InstancedMesh(
    new CircleGeometry(0.19, 24).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({
      color: "#fff0da",
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      side: 2,
    }),
    4,
  );
  discs.name = "drone-rotor-blur";
  discs.frustumCulled = false;
  return discs;
}

function lightUp(model: Object3D, lampsLit: boolean): void {
  nodeNamed(model, "drone-light").traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const { material } = object;
    if (!(material instanceof MeshStandardMaterial))
      throw new Error("The drone's light has no material to glow with");
    material.emissive.set(CYAN);
    material.emissiveIntensity = lampsLit ? 4 : 1.2;
  });
}

function createDrone(
  flock: Flock,
  places: (name: string) => Vector3,
  { speed, path }: CastList["drone"],
  look: Look,
) {
  const route = createClosedPath(path);
  const still = ["drone-shell", "drone-frame", "drone-light"].map((name) =>
    flock.copy(name),
  );
  const parcel = flock.copy("drone-parcel");
  const hubs = [0, 1, 2, 3].map((k) => ({
    at: places(`drone-rotor-${k}`),
    rotor: flock.copy("drone-rotor"),
  }));
  const discs = createRotorDiscs();
  const halo = lookHabits[look.look].lampsLit ? createHalo(0.6) : null;
  const lamp = places("drone-light");
  const patch: Patch = {
    at: new Vector3(),
    size: [0.55, 0.55],
    turn: 0,
    strength: 0.6,
  };
  const shadow = createBlobShadows([patch], look.shadow.tint);
  shadow.name = "drone-shadow";
  shadow.frustumCulled = false;
  const darkness = shadow.geometry.getAttribute("strength");

  const update = (time: number) => {
    const { position, heading, slope, bend } = route.at(
      droneDistance(route.length, speed, time),
    );
    position.y += Math.sin(time * 2.1) * 0.05;
    // Nose down when it hurries, and leaning into the turns.
    const hurry =
      droneDistance(route.length, speed, time + 0.1) -
      droneDistance(route.length, speed, time);
    framed(
      root,
      position,
      heading,
      hurry * 0.7 - slope * 0.08,
      MathUtils.clamp(-bend * hurry * 22, -0.38, 0.38),
      1,
    );
    for (const copy of still) copy.put(root);
    parcel.put(
      part
        .copy(root)
        .multiply(step.makeRotationX(Math.sin(time * 1.7) * 0.07))
        .multiply(step.makeRotationZ(Math.sin(time * 1.3) * 0.06)),
    );
    for (const [k, { at, rotor }] of hubs.entries()) {
      part.copy(root).multiply(step.makeTranslation(at));
      discs.setMatrixAt(k, part);
      const spin = (k % 3 === 0 ? 1 : -1) * time * 31 + k;
      rotor.put(part.multiply(step.makeRotationY(spin)));
    }
    discs.instanceMatrix.needsUpdate = true;
    halo?.position.copy(lamp).applyMatrix4(root);

    // The shadow lies on the lawn and fades as the drone climbs.
    patch.at.set(position.x, 0.03, position.z);
    patch.turn = heading;
    layPatch(shadow, 0, patch);
    shadow.instanceMatrix.needsUpdate = true;
    darkness.setX(0, 0.65 * (1 - MathUtils.smoothstep(position.y, 2.5, 7.5)));
    darkness.needsUpdate = true;
  };

  return { extras: [discs, shadow, ...(halo ? [halo] : [])], update };
}

/** The butterflies rest from dusk to dawn. */
export function createFlyers(
  model: Object3D,
  {
    birds,
    butterflies,
    drone,
  }: Pick<CastList, "birds" | "butterflies" | "drone">,
  look: Look,
): Cast {
  const places = (name: string) => {
    const node = nodeNamed(model, name);
    return node.position.clone();
  };
  const { lampsLit, butterfliesAsleep } = lookHabits[look.look];
  lightUp(model, lampsLit);

  const flock = createFlock(model);
  const flyBirds = createBirds(flock, places("bird-shoulder"), birds);
  const flyButterflies = butterfliesAsleep
    ? null
    : createButterflies(flock, places("butterfly-root"), butterflies);
  const flyDrone = createDrone(flock, places, drone, look);
  flock.build();
  const group = new Group().add(...flock.group.children, ...flyDrone.extras);

  const update = (time: number) => {
    flyBirds(time);
    flyButterflies?.(time);
    flyDrone.update(time);
    flock.commit();
  };
  update(0);
  return { group, bodies: [], update };
}
