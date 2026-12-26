import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listenForThumb, stickSteering, type Thumb } from "./drive-stick";
import { LET_GO, withThumb } from "./steering";

let pad: HTMLElement;
let turned: EventTarget;
let shown: Thumb | null;
let stop: () => void;

beforeEach(() => {
  turned = new EventTarget();
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), { matchMedia: () => turned }),
  );
  vi.stubGlobal("document", new EventTarget());
  pad = Object.assign(new EventTarget(), {
    setPointerCapture() {},
  }) as unknown as HTMLElement;
  stop = listenForThumb(pad, (thumb) => {
    shown = thumb;
  });
});

afterEach(() => {
  stop();
  vi.unstubAllGlobals();
});

function pointer(type: string, x: number, y: number, pointerId = 1) {
  const event = Object.assign(new Event(type), {
    pointerId,
    button: 0,
    clientX: x,
    clientY: y,
  });
  pad.dispatchEvent(event);
}
/** Lands and pushes all the way up. */
function push() {
  pointer("pointerdown", 100, 600);
  pointer("pointermove", 100, 500);
}

describe("stickSteering", () => {
  it.each([
    ["in the dead middle", 6, -6, 0, 0],
    ["full up", 0, -48, 1, 0],
    ["far past full", 0, -200, 1, 0],
    ["to the left", -48, 0, 0, 1],
    ["to the right", 48, 0, 0, -1],
    ["down", 0, 48, -1, 0],
    ["up and a little askew", 8, -48, 1, 0],
  ])("steers %s", (_, dx, dy, ahead, turn) => {
    const wanted = stickSteering(dx, dy);
    expect(wanted.ahead).toBeCloseTo(ahead);
    expect(wanted.turn).toBeCloseTo(turn);
  });

  it("grows from nothing past the dead middle", () => {
    expect(stickSteering(0, -28.8).ahead).toBeCloseTo(0.5);
  });
});

describe("listenForThumb", () => {
  it("steers from where the thumb lands, and ignores a second finger", () => {
    push();
    pointer("pointerdown", 300, 600, 2);
    pointer("pointermove", 300, 700, 2);
    pointer("pointerup", 300, 700, 2);
    expect(withThumb(LET_GO)).toEqual({ ahead: 1, turn: 0 });
    expect(shown).toEqual({ x: 100, y: 600, dx: 0, dy: -100 });
  });

  it("adds no more than full to what the keys want", () => {
    push();
    expect(withThumb({ ahead: 1, turn: -1 })).toEqual({ ahead: 1, turn: -1 });
  });

  it("leaves the mouse to looking around", () => {
    pad.dispatchEvent(
      Object.assign(new Event("pointerdown"), {
        pointerId: 1,
        pointerType: "mouse",
        button: 0,
        clientX: 100,
        clientY: 600,
      }),
    );
    pointer("pointermove", 100, 500);
    expect(withThumb(LET_GO)).toEqual(LET_GO);
  });

  it.each(["pointerup", "pointercancel", "lostpointercapture"])(
    "lets go on %s",
    (type) => {
      push();
      pointer(type, 100, 500);
      expect(withThumb(LET_GO)).toEqual(LET_GO);
      expect(shown).toBeNull();
    },
  );

  it.each([
    ["the window loses focus", () => window.dispatchEvent(new Event("blur"))],
    [
      "the tab is hidden",
      () => document.dispatchEvent(new Event("visibilitychange")),
    ],
    ["the phone is turned", () => turned.dispatchEvent(new Event("change"))],
    ["it ends", () => stop()],
  ])("lets go when %s, and the same finger steers no more", (_, happens) => {
    push();
    happens();
    pointer("pointermove", 100, 400);
    expect(withThumb(LET_GO)).toEqual(LET_GO);
  });
});
