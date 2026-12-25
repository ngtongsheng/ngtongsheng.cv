import { spawnSync } from "node:child_process";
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

function check(
  sets: Record<string, number>,
  newSets: number,
  total = 1000,
  phone = 1000,
) {
  const budget = join(root, "budget.json");
  writeFileSync(budget, JSON.stringify({ sets, newSets, total, phone }));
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
    const { status, stdout } = check({ corner: 30, land: 9, shops: 5 }, 10, 50);
    expect(status).toBe(0);
    expect(stdout).toMatch(/new sets +8 kB +8 kB +9 kB +9 kB/);
    expect(stdout).toMatch(/total +38 kB +38 kB +38 kB +38 kB +of 50 kB/);
  });

  it("fails when one look of a set is over its share", () => {
    exported("land", { dawn: 8, day: 8, dusk: 10, night: 10 });
    const { status, stderr } = check({ corner: 30, land: 9 }, 100);
    expect(status).toBe(1);
    expect(stderr).toContain("land is over its share by night");
  });

  it("fails when the new sets fit one by one but not together", () => {
    exported("corner", { dawn: 30, day: 30, dusk: 30, night: 30 });
    exported("land", { dawn: 8, day: 8, dusk: 8, night: 8 });
    exported("shops", { dawn: 8, day: 8, dusk: 8, night: 8 });
    const { status, stderr } = check({ corner: 30, land: 9, shops: 9 }, 15);
    expect(status).toBe(1);
    expect(stderr).toContain("together");
  });

  it("fails when all shares are kept but the total is not", () => {
    exported("corner", { dawn: 20, day: 20, dusk: 20, night: 30 });
    exported("land", { dawn: 8, day: 8, dusk: 8, night: 8 });
    const { status, stderr } = check({ corner: 30, land: 9 }, 9, 35);
    expect(status).toBe(1);
    expect(stderr).toBe("Problem: Everything together is too big by night\n");
  });

  it("counts the characters' one manifest for all looks, outside the new sets", () => {
    const folder = join(root, "scene", "characters");
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, "people.bin"), Buffer.alloc(20_000));
    writeFileSync(
      join(folder, "characters.json"),
      JSON.stringify({ files: { people: { file: "people.bin" } } }),
    );
    const { status, stdout } = check({ corner: 30, characters: 25 }, 1);
    expect(status).toBe(0);
    expect(stdout).toMatch(/characters( +20 kB){4}/);
    expect(stdout).toMatch(/new sets( +0 kB){4}/);
  });

  it("counts the sky's one manifest, outside the new sets, and holds it to its share", () => {
    const folder = join(root, "scene", "sky");
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, "clouds.bin"), Buffer.alloc(301_000));
    writeFileSync(
      join(folder, "sky.json"),
      JSON.stringify({ files: { clouds: { file: "clouds.bin" } } }),
    );
    const { status, stdout, stderr } = check({ corner: 30, sky: 300 }, 1);
    expect(status).toBe(1);
    expect(stdout).toMatch(/sky( +301 kB){4}/);
    expect(stdout).toMatch(/new sets( +0 kB){4}/);
    expect(stderr).toContain("sky is over its share");
  });

  it("counts a phone's files in place of the usual ones and holds them to their own total", () => {
    const folder = join(root, "scene", "land");
    exported("land", { dawn: 8, day: 8, dusk: 8, night: 8 });
    writeFileSync(join(folder, "small.bin"), Buffer.alloc(3_000));
    writeFileSync(join(folder, "extra.bin"), Buffer.alloc(1_000));
    writeFileSync(
      join(folder, "night.json"),
      JSON.stringify({
        files: {
          solid: { file: "night.bin" },
          model: { file: "extra.bin" },
        },
        phone: { solid: { file: "small.bin" } },
      }),
    );
    const { status, stdout, stderr } = check({ land: 9 }, 15, 20, 7);
    expect(status).toBe(1);
    expect(stdout).toMatch(/total +8 kB +8 kB +8 kB +9 kB +of 20 kB/);
    expect(stdout).toMatch(/phone total +8 kB +8 kB +8 kB +4 kB +of 7 kB/);
    expect(stderr).toContain("phone files are too big by dawn");
    expect(stderr).not.toContain("by night");
  });

  it("fails on a set without a share or without one of its looks", () => {
    exported("extra", { dawn: 1, day: 1, dusk: 1, night: 1 });
    exported("land", { day: 1 });
    const { status, stderr } = check({ corner: 30, land: 9 }, 15);
    expect(status).toBe(1);
    expect(stderr).toContain("extra has no share");
    expect(stderr).toContain("land has a manifest for day only");
  });
});
