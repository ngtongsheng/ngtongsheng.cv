import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import layout from "../../../public/scene/land/layout.json" with {
  type: "json",
};
import cast from "./cast.json" with { type: "json" };
import { parseCast, parseLayout } from "./load-characters";
import { roamingPlace } from "./sheep";

const { seats } = parseLayout(layout);
const taken = [...parseCast(cast).people, ...parseCast(cast).cats];

describe("the sheep's circles", () => {
  it.each(parseCast(cast).sheep)(
    "keeps $seat clear of everyone's seat",
    ({ seat: name, roam, turn = 0 }) => {
      const seat = seats.get(name);
      if (!seat) throw new Error(`The layout has no seat ${name}`);
      const spot = new Vector3();
      for (let along = 0; along < 2 * Math.PI * Math.abs(roam); along += 0.05) {
        roamingPlace({ ...seat, turn: seat.turn + turn }, roam, along, spot);
        for (const other of taken) {
          const there = seats.get(other.seat);
          if (!there) continue;
          const away = Math.hypot(spot.x - there.at[0], spot.z - there.at[2]);
          expect(away, other.seat).toBeGreaterThan(0.5);
        }
      }
    },
  );
});
