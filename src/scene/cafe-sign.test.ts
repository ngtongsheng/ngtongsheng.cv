import { describe, expect, it } from "vitest";
import { signText } from "./cafe-sign";

describe("signText", () => {
  it("keeps short names as they are", () => {
    expect(signText("Acme")).toBe("Acme");
  });

  it("caps names at 24 characters", () => {
    expect(signText("A very long company name indeed")).toBe(
      "A very long company name",
    );
  });

  it("counts an emoji as one character", () => {
    expect(signText(`${"😀".repeat(30)}`)).toBe("😀".repeat(24));
  });

  it("gives nothing for null or blank text", () => {
    expect(signText(null)).toBeNull();
    expect(signText("   ")).toBeNull();
  });
});
