// Usage: pnpm scene:bake [--set corner] [--samples 256] [--size 4096] [--melt] [--quality 60]
// Bakes one set of the island, exports its web files and formats their manifests. art/README.md explains sets.
import { spawnSync } from "node:child_process";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    set: { type: "string", default: "corner" },
    samples: { type: "string" },
    size: { type: "string" },
    melt: { type: "boolean", default: false },
    quality: { type: "string" },
  },
});

function run(...command) {
  const { status, error } = spawnSync(process.execPath, command, {
    stdio: "inherit",
  });
  if (error) throw error;
  if (status !== 0) process.exit(status ?? 1);
}

const given = (name) =>
  values[name] === undefined ? [] : [`--${name}`, values[name]];
const set = given("set");

run(
  "art/run-blender.mjs",
  "art/bake.py",
  ...set,
  ...given("samples"),
  ...given("size"),
  ...(values.melt ? ["--melt"] : []),
);
run("art/run-blender.mjs", "art/export.py", ...set, ...given("quality"));
run(
  "node_modules/@biomejs/biome/bin/biome",
  "format",
  "--write",
  `public/scene/${values.set}`,
);
