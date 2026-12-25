// Usage: pnpm scene:size [--budget art/budget.json] [--scenes public/scene]
// Prints how much a visitor downloads per set and look, on a computer and on a phone, and exits 1 when that is more than
// art/budget.json allows.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

const LOOKS = ["dawn", "day", "dusk", "night"];
const CORNER = "corner";
/** One set of files for all looks each, listed in a manifest named after the folder (art/characters, art/sky). */
const ALL_LOOKS = ["characters", "sky"];
/** These have shares of their own; all other sets together stay under `newSets`. */
const OWN_SHARE = [CORNER, ...ALL_LOOKS];

const { values } = parseArgs({
  options: {
    budget: { type: "string", default: "art/budget.json" },
    scenes: { type: "string", default: "public/scene" },
  },
});

const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));

const manifestOf = (name, look) =>
  join(values.scenes, name, `${ALL_LOOKS.includes(name) ? name : look}.json`);

/**
 * Bytes on disk, not the numbers in the manifest: those could be stale. A phone takes the files under `phone` in place of
 * those of the same name.
 */
function sizesOf(folder, manifest) {
  const { files, phone } = readJson(manifest);
  const sum = (list) =>
    Object.values(list).reduce(
      (total, { file }) => total + statSync(join(folder, file)).size,
      0,
    );
  return { usual: sum(files), phone: sum({ ...files, ...phone }) };
}

const budget = readJson(values.budget);
const problems = [];
const sums = Object.fromEntries(
  [...OWN_SHARE, "rest"].map((name) => [
    name,
    Object.fromEntries(LOOKS.map((look) => [look, 0])),
  ]),
);
const phoneTotals = Object.fromEntries(LOOKS.map((look) => [look, 0]));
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
  const measured = Object.fromEntries(
    LOOKS.map((look) => [look, sizesOf(folder, manifestOf(name, look))]),
  );
  const sizes = Object.fromEntries(
    LOOKS.map((look) => [look, measured[look].usual]),
  );
  row(name, sizes, limit ?? 0);
  const sum = OWN_SHARE.includes(name) ? sums[name] : sums.rest;
  for (const look of LOOKS) {
    sum[look] += sizes[look];
    phoneTotals[look] += measured[look].phone;
    if (sizes[look] > limit * 1000)
      problems.push(`${name} is over its share by ${look}`);
  }
}
row("new sets", sums.rest, budget.newSets);
const totals = Object.fromEntries(
  LOOKS.map((look) => [
    look,
    Object.values(sums).reduce((total, sum) => total + sum[look], 0),
  ]),
);
row("total", totals, budget.total);
row("phone total", phoneTotals, budget.phone);
for (const look of LOOKS) {
  if (sums.rest[look] > budget.newSets * 1000)
    problems.push(`The new sets together are too big by ${look}`);
  if (totals[look] > budget.total * 1000)
    problems.push(`Everything together is too big by ${look}`);
  if (phoneTotals[look] > budget.phone * 1000)
    problems.push(`The phone files are too big by ${look}`);
}

for (const problem of problems) console.error(`Problem: ${problem}`);
if (problems.length > 0) process.exitCode = 1;
