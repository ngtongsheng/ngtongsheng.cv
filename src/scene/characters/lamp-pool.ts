/** A fixed number of live point lights that stand in for however many lamps the island has. */
import { type Color, Group, PointLight, type Vector3 } from "three";

/** Lamps kept lit around each place that matters. */
const PER_FOCUS = 3;
const FOCUSES = 2;
/** Seconds to fade a lamp in or out. */
const FADE = 0.6;
/** A lit lamp counts as this much closer, so two equally far lamps do not take turns. */
const LOYALTY = 0.85;

export interface Lamp {
  position: Vector3;
  colour: Color;
  strength: number;
}

interface Slot {
  light: PointLight;
  lamp: Lamp | null;
  /** 0 is dark, 1 is the lamp's full strength. */
  share: number;
}

export interface LampPool {
  /** Always holds the same number of lights: another count would rebuild every lit shader. */
  lights: Group;
  /** `lift` brightens all lamps together. */
  update(
    delta: number,
    focuses: readonly [Vector3, Vector3],
    lift: number,
  ): void;
}

export function createLampPool(lamps: readonly Lamp[]): LampPool {
  const lights = new Group();
  const slots = Array.from({ length: PER_FOCUS * FOCUSES }, (): Slot => {
    const light = new PointLight(0xffffff, 0);
    lights.add(light);
    return { light, lamp: null, share: 0 };
  });
  let started = false;

  const chosen = (focuses: readonly Vector3[]) => {
    const lit = new Set(slots.map(({ lamp }) => lamp));
    const wanted = new Set<Lamp>();
    for (const focus of focuses) {
      const distance = (lamp: Lamp) =>
        lamp.position.distanceTo(focus) * (lit.has(lamp) ? LOYALTY : 1);
      const near = lamps
        .filter((lamp) => !wanted.has(lamp))
        .sort((a, b) => distance(a) - distance(b));
      for (const lamp of near.slice(0, PER_FOCUS)) wanted.add(lamp);
    }
    return wanted;
  };

  return {
    lights,
    update(delta, focuses, lift) {
      const wanted = chosen(focuses);
      const waiting = new Set(wanted);
      for (const { lamp } of slots) if (lamp) waiting.delete(lamp);
      // The first picture shows the lamps burning, not coming on.
      const step = started ? delta / FADE : 1;
      started = true;
      for (const slot of slots) {
        const { light } = slot;
        if (slot.lamp && !wanted.has(slot.lamp)) {
          slot.share = Math.max(0, slot.share - step);
          if (slot.share === 0) slot.lamp = null;
        }
        if (!slot.lamp) {
          const [next] = waiting;
          if (next) {
            waiting.delete(next);
            slot.lamp = next;
            light.position.copy(next.position);
            light.color.copy(next.colour);
          }
        }
        if (slot.lamp && wanted.has(slot.lamp))
          slot.share = Math.min(1, slot.share + step);
        light.intensity = (slot.lamp?.strength ?? 0) * slot.share * lift;
      }
    },
  };
}
