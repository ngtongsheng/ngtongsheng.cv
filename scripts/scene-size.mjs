// Usage: pnpm scene:size [--budget art/budget.json] [--scenes public/scene]
// Prints how much a visitor downloads by look: per set with everything, and altogether on a computer and on a phone, at first
// and whole: with the sharp pictures that follow the first zoom in and the map of play. Exits 1 when that is more than
// art/budget.json allows.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { gzipSync } from "node:zlib";

const LOOKS = ["dawn", "day", "dusk", "night"];
/** One set of files for all looks each, listed in a manifest named after the folder (art/characters, art/sky). */
const ALL_LOOKS = ["characters", "sky"];
/** What a visitor downloads: at first, and with the sharp pictures of the first zoom in. Also the names in the budget. */
const KINDS = ["computer", "phone"];
const STEPS = ["first", "whole"];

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
 * those of the same name, and its own sharp ones.
 */
function sizesOf(folder, manifest) {
  const { files, sharp = {}, phone = {} } = readJson(manifest);
  const { sharp: phoneSharp = {}, ...phoneFiles } = phone;
  const sum = (list) =>
    Object.values(list).reduce(
      (total, { file }) => total + statSync(join(folder, file)).size,
      0,
    );
  const both = (first, later) => ({
    first: sum(first),
    whole: sum(first) + sum(later),
  });
  return {
    computer: both(files, sharp),
    phone: both({ ...files, ...phoneFiles }, phoneSharp),
  };
}

const budget = readJson(values.budget);
const problems = [];
const perLook = (sizeAt) =>
  Object.fromEntries(LOOKS.map((look) => [look, sizeAt(look)]));
const totals = KINDS.flatMap((kind) =>
  STEPS.map((step) => ({ kind, step, sizes: perLook(() => 0) })),
);
const kB = (bytes) => `${(bytes / 1000).toFixed(0).padStart(6)} kB`;
const row = (name, sizes, limit) =>
  console.log(
    `${name.padEnd(15)}${LOOKS.map((look) => kB(sizes[look])).join("")}  of ${limit} kB`,
  );

console.log(
  `${"".padEnd(15)}${LOOKS.map((look) => look.padStart(9)).join("")}`,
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
  const measured = perLook((look) => sizesOf(folder, manifestOf(name, look)));
  const sizes = perLook((look) => measured[look].computer.whole);
  row(name, sizes, limit ?? 0);
  for (const look of LOOKS) {
    if (sizes[look] > limit * 1000)
      problems.push(`${name} is over its share by ${look}`);
    for (const total of totals)
      total.sizes[look] += measured[look][total.kind][total.step];
  }
}
/** Fetched by play only, and served compressed. */
const playMap = join(values.scenes, "land", "drive-map.json");
if (existsSync(playMap)) {
  const packed = gzipSync(readFileSync(playMap)).length;
  for (const { step, sizes } of totals)
    if (step === "whole") for (const look of LOOKS) sizes[look] += packed;
}
for (const { kind, step, sizes } of totals) {
  const limit = budget[kind][step];
  row(`${kind} ${step}`, sizes, limit);
  for (const look of LOOKS)
    if (sizes[look] > limit * 1000)
      problems.push(`The ${step} download of a ${kind} is too big by ${look}`);
}

for (const problem of problems) console.error(`Problem: ${problem}`);
if (problems.length > 0) process.exitCode = 1;
