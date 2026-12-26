import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type DriveKeys, listenForKeys } from "./drive-keys";

let keys: DriveKeys;

beforeEach(() => {
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("document", new EventTarget());
  keys = listenForKeys();
});

afterEach(() => {
  keys.dispose();
  vi.unstubAllGlobals();
});

function press(code: string, more: Partial<KeyboardEvent> = {}) {
  const event = new Event("keydown", { cancelable: true });
  window.dispatchEvent(Object.assign(event, { code, ...more }));
  return event;
}
const release = (code: string) =>
  window.dispatchEvent(Object.assign(new Event("keyup"), { code }));

describe("listenForKeys", () => {
  it("steers with arrows and with WASD", () => {
    press("ArrowUp");
    press("KeyA");
    expect(keys.steering()).toEqual({ ahead: 1, turn: 1 });
    release("ArrowUp");
    release("KeyA");
    press("KeyS");
    press("ArrowRight");
    expect(keys.steering()).toEqual({ ahead: -1, turn: -1 });
  });

  it("does nothing for opposite keys, and no more for two of the same", () => {
    press("ArrowUp");
    press("KeyW");
    press("ArrowLeft");
    press("ArrowRight");
    expect(keys.steering()).toEqual({ ahead: 1, turn: 0 });
  });

  it("keeps the page from scrolling, but leaves other keys alone", () => {
    expect(press("ArrowDown").defaultPrevented).toBe(true);
    expect(press("Tab").defaultPrevented).toBe(false);
  });

  it.each(["ctrlKey", "altKey", "metaKey"])(
    "leaves keys with %s to the browser",
    (modifier) => {
      expect(press("KeyW", { [modifier]: true }).defaultPrevented).toBe(false);
      expect(keys.steering()).toEqual({ ahead: 0, turn: 0 });
    },
  );

  it.each([
    ["the window loses focus", () => window.dispatchEvent(new Event("blur"))],
    [
      "the tab is hidden",
      () => document.dispatchEvent(new Event("visibilitychange")),
    ],
    ["it ends", () => keys.dispose()],
  ])("lets go of a held key when %s", (_, happens) => {
    press("ArrowUp");
    happens();
    expect(keys.steering()).toEqual({ ahead: 0, turn: 0 });
  });
});
