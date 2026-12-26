/** What a look means for everything that moves. */
import type { LookName } from "../load-scene";

export interface LookHabits {
  /** The lamps burn, and so do the lights that people switch on with them. */
  lampsLit: boolean;
  /** The moon is the brightest light in the sky, so whites lose their warmth. */
  moonlit: boolean;
  butterfliesAsleep: boolean;
}

export const lookHabits: Record<LookName, LookHabits> = {
  dawn: { lampsLit: false, moonlit: false, butterfliesAsleep: false },
  day: { lampsLit: false, moonlit: false, butterfliesAsleep: false },
  dusk: { lampsLit: true, moonlit: false, butterfliesAsleep: true },
  night: { lampsLit: true, moonlit: true, butterfliesAsleep: true },
};
