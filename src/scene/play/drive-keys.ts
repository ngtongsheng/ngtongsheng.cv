/** Arrows and WASD as steering. Listens from the start until `dispose`. */
import type { Steering } from "./steering";

/** By their place on the keyboard, so that WASD is where it belongs in every layout. */
const KEYS = new Map<string, Steering>([
  ["ArrowUp", { ahead: 1, turn: 0 }],
  ["KeyW", { ahead: 1, turn: 0 }],
  ["ArrowDown", { ahead: -1, turn: 0 }],
  ["KeyS", { ahead: -1, turn: 0 }],
  ["ArrowLeft", { ahead: 0, turn: 1 }],
  ["KeyA", { ahead: 0, turn: 1 }],
  ["ArrowRight", { ahead: 0, turn: -1 }],
  ["KeyD", { ahead: 0, turn: -1 }],
]);

export interface DriveKeys {
  steering(): Steering;
  dispose(): void;
}

export function listenForKeys(): DriveKeys {
  const held = new Set<string>();
  const letGo = () => held.clear();
  const onDown = (event: KeyboardEvent) => {
    // With a modifier the keys belong to the browser, which may also keep the release of a held one to itself.
    if (event.ctrlKey || event.altKey || event.metaKey) return letGo();
    if (!KEYS.has(event.code)) return;
    event.preventDefault();
    held.add(event.code);
  };
  const onUp = (event: KeyboardEvent) => {
    held.delete(event.code);
  };
  window.addEventListener("keydown", onDown);
  window.addEventListener("keyup", onUp);
  // A key that goes up elsewhere is never heard of.
  window.addEventListener("blur", letGo);
  document.addEventListener("visibilitychange", letGo);

  return {
    steering() {
      const wanted = [...held].flatMap((code) => KEYS.get(code) ?? []);
      const sum = (axis: keyof Steering) =>
        Math.sign(wanted.reduce((total, key) => total + key[axis], 0));
      return { ahead: sum("ahead"), turn: sum("turn") };
    },
    dispose() {
      letGo();
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
      window.removeEventListener("blur", letGo);
      document.removeEventListener("visibilitychange", letGo);
    },
  };
}
