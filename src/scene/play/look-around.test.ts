import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLookAround, type LookAround } from "./look-around";

const FRAME = 1 / 60;

/** Just enough of an element for `closest` and the capture. */
class FakeElement extends EventTarget {
  readonly clientWidth = 1000;
  readonly isPad: boolean;
  constructor(isPad: boolean) {
    super();
    this.isPad = isPad;
  }
  closest() {
    return this.isPad ? this : null;
  }
  setPointerCapture() {}
}

let island: FakeElement;
let pad: FakeElement;
let around: LookAround;
let stop: () => void;

beforeEach(() => {
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("document", new EventTarget());
  vi.stubGlobal("Element", FakeElement);
  vi.stubGlobal("WheelEvent", { DOM_DELTA_PIXEL: 0 });
  island = new FakeElement(false);
  pad = new FakeElement(true);
  around = createLookAround(island as unknown as HTMLElement, false);
  stop = around.listen();
});
afterEach(() => {
  stop();
  vi.unstubAllGlobals();
});

function send(type: string, target: FakeElement, more: object) {
  const event = new Event(type, { cancelable: true });
  Object.defineProperty(event, "target", { value: target });
  window.dispatchEvent(Object.assign(event, { button: 0, ...more }));
  return event;
}
function drag(target: FakeElement, pointerType: string, pointerId = 1) {
  const at = { pointerId, pointerType };
  send("pointerdown", target, { ...at, clientX: 100, clientY: 100 });
  send("pointermove", target, { ...at, clientX: 200, clientY: 200 });
}
function wait(seconds: number, speed: number) {
  for (let passed = 0; passed < seconds; passed += FRAME)
    around.advance(FRAME, speed);
}

describe("createLookAround", () => {
  it.each([
    ["a mouse on the island", "mouse", () => island, true],
    ["a finger on the island", "touch", () => island, true],
    ["a mouse on the stick", "mouse", () => pad, true],
    ["a thumb on the stick", "touch", () => pad, false],
    ["a mouse elsewhere", "mouse", () => new FakeElement(false), false],
  ])("looks around with %s: %s", (_, type, target, looks) => {
    drag(target(), type);
    expect(around.look.round !== 0).toBe(looks);
    expect(around.look.up > 0).toBe(looks);
  });

  it("ignores a second finger, so that a pinch does nothing more", () => {
    drag(island, "touch");
    const { round } = around.look;
    drag(island, "touch", 2);
    expect(around.look.round).toBe(round);
  });

  it("goes back behind him a second after the drag, once he drives", () => {
    drag(island, "mouse");
    const { round } = around.look;
    wait(2, 5);
    expect(around.look.round).toBe(round);
    send("pointerup", island, { pointerId: 1 });
    wait(5, 0);
    expect(around.look.round).toBe(round);
    wait(0.9, 5);
    expect(around.look.round).toBe(round);
    wait(2, 5);
    expect(Math.abs(around.look.round)).toBeLessThan(0.02);
  });

  it("changes the distance with the wheel between 4 and 11 m, not with a pinch", () => {
    const wheel = (deltaY: number, ctrlKey = false) =>
      send("wheel", pad, { deltaY, deltaMode: 0, ctrlKey });
    expect(wheel(100, true).defaultPrevented).toBe(true);
    expect(around.look.distance).toBe(7.5);
    wheel(100);
    expect(around.look.distance).toBe(8);
    for (let i = 0; i < 30; i++) wheel(100);
    expect(around.look.distance).toBe(11);
    for (let i = 0; i < 30; i++) wheel(-100);
    expect(around.look.distance).toBe(4);
  });

  it("lets go when the window loses focus", () => {
    drag(island, "mouse");
    window.dispatchEvent(new Event("blur"));
    const { round } = around.look;
    send("pointermove", island, { pointerId: 1, clientX: 900, clientY: 100 });
    expect(around.look.round).toBe(round);
  });
});
