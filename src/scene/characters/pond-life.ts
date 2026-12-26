/** What lives in the pond: three ducks paddling and a fish that leaps, each with its ripples. */
import {
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  type Object3D,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  Vector3,
} from "three";
import type { Manifest } from "../load-scene";
import { type SkyLook, skyLooks } from "../sky/sky-looks";
import { createBlobShadows, layPatch, type Patch } from "./blob-shadows";
import type { Cast } from "./cast";
import { type ClosedPath, createClosedPath } from "./closed-path";
import { createFlock } from "./flock";
import type { CastList, Pond } from "./load-characters";

/** Seconds the fish is in the air, and seconds a ripple takes to spread and fade. */
export const LEAP = 1.1;
const SPREAD = 1.8;
/** Seconds between two leaps on average; each is up to two more or less. */
const PERIOD = 7;
/** The fish leaves and enters the water this deep, so it does not pop into view. */
const UNDER = 0.14;
const DUCK_GAP = 0.82;
const DUCK_SIZE = 1.05;
/** Rings behind each duck. */
const WAKE = 3;
const UP = new Vector3(0, 1, 0);

function chance(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** When leap `n` starts. Two follow each other 5 to 9 seconds apart. */
export function leapStart(n: number): number {
  return n * PERIOD + 2 * chance(n);
}

/** Seconds since the last leap started. */
export function sinceLeap(time: number): number {
  const n = Math.floor(time / PERIOD);
  return time - leapStart(leapStart(n) > time ? n - 1 : n);
}

/** Flat rings on the water, each with its own width and strength. */
function createRipples(count: number, colour: SkyLook["water"]["ring"]) {
  const geometry = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const strength = new InstancedBufferAttribute(new Float32Array(count), 1);
  geometry.setAttribute("strength", strength);
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      // Linear light: the tone pass turns it into screen colour.
      colour: { value: new Vector3(...colour) },
    },
    vertexShader: `
      attribute float strength;
      varying float vStrength;
      varying vec2 vPlace;
      void main() {
        vStrength = strength;
        vPlace = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 colour;
      varying float vStrength;
      varying vec2 vPlace;
      void main() {
        float ring = 1.0 - smoothstep(0.02, 0.13, abs(length(vPlace) - 0.86));
        gl_FragColor = vec4(colour, ring * vStrength);
      }`,
  });
  const mesh = new InstancedMesh(geometry, material, count);
  mesh.name = "ripples";
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  const laid = new Matrix4();
  return {
    mesh,
    put(i: number, at: Vector3, radius: number, faint: number) {
      laid.makeScale(radius, 1, radius).setPosition(at.x, at.y + 0.008, at.z);
      mesh.setMatrixAt(i, laid);
      strength.setX(i, faint);
    },
    commit() {
      mesh.instanceMatrix.needsUpdate = true;
      strength.needsUpdate = true;
    },
  };
}

/** How far duck `i` has paddled: an even pace with a push and a drift. */
function paddled(i: number, speed: number, time: number): number {
  return speed * time + 0.05 * Math.sin(time * 2.3 + i * 2) - i * DUCK_GAP;
}

function duckLoop(
  [x, y, z]: Pond["at"],
  loop: CastList["pond"]["ducks"]["loop"],
): ClosedPath {
  return createClosedPath(
    loop.map(([right, front]) => [x + right, y, z + front] as const),
  );
}

export function createPondLife(
  model: Object3D,
  { ducks, fish }: Pick<CastList["pond"], "ducks" | "fish">,
  pond: Pond,
  look: Pick<Manifest, "look" | "shadow">,
): Cast {
  const flock = createFlock(model);
  const paddlers = Array.from({ length: ducks.count }, () =>
    flock.copy("duck"),
  );
  const leaper = flock.copy("fish");
  flock.build();

  const [x, level, z] = pond.at;
  const route = duckLoop(pond.at, ducks.loop);
  const patches: Patch[] = paddlers.map(() => ({
    at: new Vector3(),
    size: [0.24, 0.32],
    turn: 0,
    strength: 0.75,
  }));
  const shadows = createBlobShadows(patches, look.shadow.tint);
  shadows.name = "duck-shadows";
  shadows.frustumCulled = false;
  // The rings behind the ducks, then one where the fish leaves and one where it lands.
  const ripples = createRipples(
    ducks.count * WAKE + 2,
    skyLooks[look.look].water.ring,
  );

  const from = new Vector3(x + fish.from[0], level, z + fish.from[1]);
  const to = new Vector3(x + fish.to[0], level, z + fish.to[1]);
  const course = Math.atan2(to.x - from.x, to.z - from.z);
  const reach = Math.hypot(to.x - from.x, to.z - from.z);

  const root = new Matrix4();
  const tilt = new Matrix4();
  const turn = new Quaternion();
  const roll = new Quaternion();
  const at = new Vector3();
  const size = new Vector3().setScalar(DUCK_SIZE);
  const forward = new Vector3(0, 0, 1);

  const paddle = (time: number) => {
    for (const [i, duck] of paddlers.entries()) {
      const distance = paddled(i, ducks.speed, time);
      const { position, heading } = route.at(distance);
      position.y += Math.sin(time * 2.2 + i * 2) * 0.012;
      turn
        .setFromAxisAngle(UP, heading + Math.sin(time * 3 + i) * 0.08)
        .multiply(
          roll.setFromAxisAngle(forward, Math.sin(time * 1.7 + i * 3) * 0.06),
        );
      duck.put(root.compose(position, turn, size));
      const patch = patches[i];
      if (patch) {
        patch.at.set(position.x, level, position.z);
        patch.turn = heading;
        layPatch(shadows, i, patch);
      }
      for (let k = 0; k < WAKE; k++) {
        const age = (time * 0.55 + k / WAKE + i * 0.27) % 1;
        const behind = route.at(distance - 0.16 - age * 0.4).position;
        behind.y = level;
        ripples.put(
          i * WAKE + k,
          behind,
          0.13 + age * 0.3,
          0.26 * (1 - age) * Math.min(age * 5, 1),
        );
      }
    }
    shadows.instanceMatrix.needsUpdate = true;
  };

  const leap = (time: number) => {
    const since = sinceLeap(time);
    const k = since / LEAP;
    if (k < 1) {
      const climb = fish.height + UNDER;
      at.lerpVectors(from, to, k);
      at.y = level - UNDER + 4 * climb * k * (1 - k);
      // The nose follows the way it flies.
      const pitch = Math.atan2(4 * climb * (1 - 2 * k), reach);
      turn.setFromAxisAngle(UP, course);
      root.compose(at, turn, size.setScalar(1));
      leaper.put(root.multiply(tilt.makeRotationX(-pitch)));
      size.setScalar(DUCK_SIZE);
    } else leaper.hide();
    for (const [i, { centre, age }] of [
      { centre: from, age: since },
      { centre: to, age: since - LEAP },
    ].entries()) {
      const spread = age / SPREAD;
      const alive = spread >= 0 && spread < 1;
      ripples.put(
        ducks.count * WAKE + i,
        centre,
        0.14 + Math.max(0, spread) * 0.75,
        alive ? 0.85 * (1 - spread) : 0,
      );
    }
  };

  const update = (time: number) => {
    paddle(time);
    leap(time);
    ripples.commit();
    flock.commit();
  };
  update(0);
  const group = new Group().add(...flock.group.children, shadows, ripples.mesh);
  return { group, bodies: [], update };
}
