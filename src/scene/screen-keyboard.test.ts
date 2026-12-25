import { describe, expect, it } from "vitest";
import { createKeyboardGuard } from "./screen-keyboard";

describe("createKeyboardGuard", () => {
  it("keeps the height while a screen keyboard is open", () => {
    const guard = createKeyboardGuard(true);
    guard.heightFor(360, 640, false);
    expect(guard.heightFor(360, 380, true)).toBe(640);
    expect(guard.heightFor(360, 640, true)).toBe(640);
  });

  it("keeps it until the keyboard has gone, though sending dropped the focus", () => {
    const guard = createKeyboardGuard(true);
    guard.heightFor(360, 640, false);
    guard.heightFor(360, 380, true);
    expect(guard.heightFor(360, 500, false)).toBe(640);
    expect(guard.heightFor(360, 640, false)).toBe(640);
    expect(guard.heightFor(360, 500, false)).toBe(500);
  });

  it("follows a phone that is turned while typing", () => {
    const guard = createKeyboardGuard(true);
    guard.heightFor(360, 640, false);
    guard.heightFor(360, 380, true);
    expect(guard.heightFor(640, 160, true)).toBe(160);
    expect(guard.heightFor(640, 360, true)).toBe(360);
  });

  it("follows every size without a text box in use, and on a computer", () => {
    const phone = createKeyboardGuard(true);
    phone.heightFor(360, 640, false);
    expect(phone.heightFor(360, 580, false)).toBe(580);
    const computer = createKeyboardGuard(false);
    computer.heightFor(1200, 900, false);
    expect(computer.heightFor(1200, 600, true)).toBe(600);
  });
});
