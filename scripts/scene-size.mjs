// Usage: pnpm scene:size [--budget art/budget.json] [--scenes public/scene]
// Prints how much a visitor downloads per set and look, and exits 1 when that is more than art/budget.json allows.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

const LOOKS = ["day", "night"];
const CORNER = "corner";
/** One set of files for both looks each, listed in a manifest named after the folder (art/characters, art/sky). */
const BOTH_LOOKS = ["characters", "sky"];
/** These have shares of their own; all other sets together stay under `newSets`. */
const OWN_SHARE = [CORNER, ...BOTH_LOOKS];

const { values } = parseArgs({
  options: {
    budget: { type: "string", default: "art/budget.json" },
    scenes: { type: "string", default: "public/scene" },
  },
});

const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));

const manifestOf = (name, look) =>
  join(values.scenes, name, `${BOTH_LOOKS.includes(name) ? name : look}.json`);

/** Bytes on disk, not the numbers in the manifest: those could be stale. */
function sizeOf(folder, manifest) {
  const { files } = readJson(manifest);
  return Object.values(files).reduce(
    (sum, { file }) => sum + statSync(join(folder, file)).size,
    0,
  );
}

const budget = readJson(values.budget);
const problems = [];
const sums = Object.fromEntries(
  [...OWN_SHARE, "rest"].map((name) => [name, { day: 0, night: 0 }]),
);
const kB = (bytes) => `${(bytes / 1000).toFixed(0).padStart(6)} kB`;
const row = (name, sizes, limit) =>
  console.log(
    `${name.padEnd(12)}${LOOKS.map((look) => kB(sizes[look])).join("")}  of ${limit} kB`,
  );

console.log(
  `${"".padEnd(12)}${LOOKS.map((look) => look.padStart(9)).join("")}`,
);
for (const name of readdirSync(values.scenes).sort()) {
  const folder = join(values.scenes, name);
  const looks = LOOKS.filter((look) => existsSync(manifestOf(name, look)));
  if (looks.length === 0) continue;
  if (looks.length < LOOKS.length) {
    problems.push(`${name} has a manifest for ${looks} only`);
    continue;
  }
  const limit = budget.sets[name];
  if (limit === undefined) problems.push(`${name} has no share in the budget`);
  const sizes = Object.fromEntries(
    LOOKS.map((look) => [look, sizeOf(folder, manifestOf(name, look))]),
  );
  row(name, sizes, limit ?? 0);
  const sum = OWN_SHARE.includes(name) ? sums[name] : sums.rest;
  for (const look of LOOKS) {
    sum[look] += sizes[look];
    if (sizes[look] > limit * 1000)
      problems.push(`${name} is over its share by ${look}`);
  }
}
row("new sets", sums.rest, budget.newSets);
row(
  "total",
  Object.fromEntries(
    LOOKS.map((look) => [
      look,
      Object.values(sums).reduce((total, sum) => total + sum[look], 0),
    ]),
  ),
  OWN_SHARE.reduce(
    (total, name) => total + (budget.sets[name] ?? 0),
    budget.newSets,
  ),
);
for (const look of LOOKS)
  if (sums.rest[look] > budget.newSets * 1000)
    problems.push(`The new sets together are too big by ${look}`);

for (const problem of problems) console.error(`Problem: ${problem}`);
if (problems.length > 0) process.exitCode = 1;
