import { describe, expect, it } from "vitest";
import { captionAt, spokenIn, type Timing } from "./script";

const timing: Timing = {
  length: 4,
  words: [
    { text: "The", start: 0.2, end: 0.4 },
    { text: "proxy,", start: 0.4, end: 0.8 },
    { text: "then", start: 1, end: 1.2 },
    { text: "the", start: 1.2, end: 1.4 },
    { text: "CLI.", start: 1.4, end: 2 },
  ],
  lines: [
    { text: "The proxy,", start: 0.2 },
    { text: "then the CLI.", start: 1 },
  ],
};

describe("spokenIn", () => {
  const spoken = spokenIn(timing);

  it("finds a word whatever its case and punctuation", () => {
    expect(spoken("Proxy")).toBe(0.4);
    expect(spoken("cli")).toBe(1.4);
  });
  it("finds a phrase and a later occurrence", () => {
    expect(spoken("the CLI")).toBe(1.2);
    expect(spoken("the", 2)).toBe(1.2);
  });
  it("throws when the script does not say it", () => {
    expect(() => spoken("gateway")).toThrow("gateway");
    expect(() => spoken("the", 3)).toThrow("2 times");
    expect(() => spoken("CLI then")).toThrow();
  });
});

describe("captionAt", () => {
  it("holds a line until the next one starts", () => {
    expect(captionAt(timing.lines, 0)).toBe("The proxy,");
    expect(captionAt(timing.lines, 0.99)).toBe("The proxy,");
    expect(captionAt(timing.lines, 1)).toBe("then the CLI.");
    expect(captionAt(timing.lines, 99)).toBe("then the CLI.");
  });
});
