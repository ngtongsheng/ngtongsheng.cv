import { describe, expect, it } from "vitest";
import { loadFonts, signText } from "./cafe-sign";

describe("signText", () => {
  it("keeps short names as they are", () => {
    expect(signText("Acme")).toBe("Acme");
  });

  it("caps names at 24 characters", () => {
    expect(signText("A very long company name indeed")).toBe("A very long company name");
  });

  it("counts an emoji as one character", () => {
    expect(signText(`${"😀".repeat(30)}`)).toBe("😀".repeat(24));
  });

  it("gives nothing for null or blank text", () => {
    expect(signText(null)).toBeNull();
    expect(signText("   ")).toBeNull();
  });
});

describe("loadFonts", () => {
  // next/font adds a fallback made of local("Arial"), which Android does not have.
  it("waits for the web font when the device lacks the fallback", async () => {
    let arrived = false;
    const load = async (font: string) => {
      if (font.includes("Fallback")) throw new DOMException("A network error occurred.", "NetworkError");
      await new Promise((resolve) => setTimeout(resolve, 5));
      arrived = true;
    };
    await loadFonts({ load }, '"Inter", "Inter Fallback"');
    expect(arrived).toBe(true);
  });
});
