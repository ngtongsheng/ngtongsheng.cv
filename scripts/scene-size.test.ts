import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "scene-size-"));
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

/** A set whose looks weigh this many kB. */
function exported(name: string, looks: Record<string, number>): void {
  const folder = join(root, "scene", name);
  mkdirSync(folder, { recursive: true });
  for (const [look, size] of Object.entries(looks)) {
    writeFileSync(join(folder, `${look}.bin`), Buffer.alloc(size * 1000));
    writeFileSync(
      join(folder, `${look}.json`),
      JSON.stringify({ files: { model: { file: `${look}.bin`, bytes: 1 } } }),
    );
  }
}

const ROOMY = { first: 1000, whole: 1000 };

function check(
  sets: Record<string, number>,
  { computer = ROOMY, phone = ROOMY } = {},
) {
  const budget = join(root, "budget.json");
  writeFileSync(budget, JSON.stringify({ sets, computer, phone }));
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    [
      "scripts/scene-size.mjs",
      "--budget",
      budget,
      "--scenes",
      join(root, "scene"),
    ],
    { encoding: "utf8" },
  );
  return { status, stdout, stderr };
}

describe("scene:size", () => {
  it("passes when every set fits its share", () => {
    exported("corner", { dawn: 30, day: 30, dusk: 29, night: 29 });
    exported("land", { dawn: 8, day: 8, dusk: 9, night: 9 });
    mkdirSync(join(root, "scene", "not-made-yet"));
    const { status, stdout } = check(
      { corner: 30, land: 9, shops: 5 },
      { computer: { first: 50, whole: 60 } },
    );
    expect(status).toBe(0);
    expect(stdout).toMatch(
      /computer first +38 kB +38 kB +38 kB +38 kB +of 50 kB/,
    );
    expect(stdout).toMatch(
      /computer whole +38 kB +38 kB +38 kB +38 kB +of 60 kB/,
    );
  });

  it("fails when one look of a set is over its share", () => {
    exported("land", { dawn: 8, day: 8, dusk: 10, night: 10 });
    const { status, stderr } = check({ corner: 30, land: 9 });
    expect(status).toBe(1);
    expect(stderr).toContain("land is over its share by night");
  });

  it.each([
    ["characters", 20, 0],
    ["sky", 301, 1],
  ])("counts the one manifest of the %s for all looks", (name, size, code) => {
    const folder = join(root, "scene", name);
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, "all.bin"), Buffer.alloc(size * 1000));
    writeFileSync(
      join(folder, `${name}.json`),
      JSON.stringify({ files: { all: { file: "all.bin" } } }),
    );
    const { status, stdout } = check({ characters: 25, sky: 300 });
    expect(status).toBe(code);
    expect(stdout).toMatch(new RegExp(`${name}( +${size} kB){4}`));
  });

  describe("with pictures in three sizes", () => {
    beforeEach(() => {
      const folder = join(root, "scene", "land");
      exported("land", { dawn: 1, day: 1, dusk: 1, night: 1 });
      for (const [name, size] of [
        ["model", 5],
        ["full", 40],
        ["half", 12],
        ["quarter", 3],
      ] as const)
        writeFileSync(join(folder, `${name}.bin`), Buffer.alloc(size * 1000));
      writeFileSync(
        join(folder, "night.json"),
        JSON.stringify({
          files: { model: { file: "model.bin" }, solid: { file: "half.bin" } },
          sharp: { solid: { file: "full.bin" } },
          phone: {
            solid: { file: "quarter.bin" },
            sharp: { solid: { file: "half.bin" } },
          },
        }),
      );
    });

    it("counts what each kind of device takes at first and altogether", () => {
      const { status, stdout } = check({ land: 57 });
      expect(status).toBe(0);
      expect(stdout).toMatch(/land .* 57 kB +of 57 kB/);
      expect(stdout).toMatch(/computer first .* 17 kB +of/);
      expect(stdout).toMatch(/computer whole .* 57 kB +of/);
      expect(stdout).toMatch(/phone first .* 8 kB +of/);
      expect(stdout).toMatch(/phone whole .* 20 kB +of/);
    });

    it.each([
      ["computer", "first", 17],
      ["computer", "whole", 57],
      ["phone", "first", 8],
      ["phone", "whole", 20],
    ])("holds the %s to its %s download", (kind, step, size) => {
      const limits = (limit: number) => ({
        [kind]: { ...ROOMY, [step]: limit },
      });
      expect(check({ land: 57 }, limits(size)).status).toBe(0);
      const { status, stderr } = check({ land: 57 }, limits(size - 1));
      expect(status).toBe(1);
      expect(stderr).toBe(
        `Problem: The ${step} download of a ${kind} is too big by night\n`,
      );
    });
  });

  it("adds the map of play, packed, to the whole downloads", () => {
    exported("land", { dawn: 8, day: 8, dusk: 9, night: 9 });
    const map = randomBytes(5000);
    writeFileSync(join(root, "scene", "land", "drive-map.json"), map);
    const { stdout } = check({ land: 9 });
    expect(stdout).toMatch(/computer first .* 9 kB +of/);
    expect(stdout).toMatch(/computer whole .* 14 kB +of/);
    expect(stdout).toMatch(/phone whole .* 14 kB +of/);
  });

  it("fails on a set without a share or without one of its looks", () => {
    exported("extra", { dawn: 1, day: 1, dusk: 1, night: 1 });
    exported("land", { day: 1 });
    const { status, stderr } = check({ corner: 30, land: 9 });
    expect(status).toBe(1);
    expect(stderr).toContain("extra has no share");
    expect(stderr).toContain("land has a manifest for day only");
  });
});
