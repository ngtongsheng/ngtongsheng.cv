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

function check(sets: Record<string, number>, newSets: number) {
  const budget = join(root, "budget.json");
  writeFileSync(budget, JSON.stringify({ sets, newSets }));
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
    exported("corner", { day: 30, night: 29 });
    exported("land", { day: 8, night: 9 });
    mkdirSync(join(root, "scene", "not-made-yet"));
    const { status, stdout } = check({ corner: 30, land: 9, shops: 5 }, 10);
    expect(status).toBe(0);
    expect(stdout).toMatch(/new sets +8 kB +9 kB/);
    expect(stdout).toMatch(/total +38 kB +38 kB/);
  });

  it("fails when one look of a set is over its share", () => {
    exported("land", { day: 8, night: 10 });
    const { status, stderr } = check({ corner: 30, land: 9 }, 100);
    expect(status).toBe(1);
    expect(stderr).toContain("land is over its share by night");
  });

  it("fails when the new sets fit one by one but not together", () => {
    exported("corner", { day: 30, night: 30 });
    exported("land", { day: 8, night: 8 });
    exported("shops", { day: 8, night: 8 });
    const { status, stderr } = check({ corner: 30, land: 9, shops: 9 }, 15);
    expect(status).toBe(1);
    expect(stderr).toContain("together");
  });

  it("counts the characters' one manifest for both looks, outside the new sets", () => {
    const folder = join(root, "scene", "characters");
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, "people.bin"), Buffer.alloc(20_000));
    writeFileSync(
      join(folder, "characters.json"),
      JSON.stringify({ files: { people: { file: "people.bin" } } }),
    );
    const { status, stdout } = check({ corner: 30, characters: 25 }, 1);
    expect(status).toBe(0);
    expect(stdout).toMatch(/characters +20 kB +20 kB/);
    expect(stdout).toMatch(/new sets +0 kB +0 kB/);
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
    expect(stdout).toMatch(/sky +301 kB +301 kB/);
    expect(stdout).toMatch(/new sets +0 kB +0 kB/);
    expect(stderr).toContain("sky is over its share");
  });

  it("fails on a set without a share or without one of its looks", () => {
    exported("extra", { day: 1, night: 1 });
    exported("land", { day: 1 });
    const { status, stderr } = check({ corner: 30, land: 9 }, 15);
    expect(status).toBe(1);
    expect(stderr).toContain("extra has no share");
    expect(stderr).toContain("land has a manifest for day only");
  });
});
