// Usage: pnpm scene:bake [--all | --set land,shops] [--looks dawn,day,dusk,night] [--samples 256] [--size 4096] [--melt]
//                        [--quality 60]
// Bakes sets of the island one look at a time, exports the web files of each set whose looks are all there, and formats
// its manifests. Stop it whenever you like: the same command goes on where it was and skips what is done. It never stops
// another program but waits for memory and for the graphics card. art/README.md explains sets.
import { spawnSync } from "node:child_process";
import { freemem } from "node:os";
import { setTimeout as pause } from "node:timers/promises";
import { parseArgs } from "node:util";

const LEAST_FREE_GB = 12;
/** The desktop alone holds about 2 GB. More than this is a model, a training or a game. */
const BUSY_CARD_MB = 5000;
const GPU_JOBS = /blender|python/i;
const WAIT_MINUTES = 5;

const { values } = parseArgs({
  options: {
    all: { type: "boolean", default: false },
    set: { type: "string", default: "corner" },
    looks: { type: "string" },
    samples: { type: "string" },
    size: { type: "string" },
    melt: { type: "boolean", default: false },
    quality: { type: "string" },
  },
});

const given = (name) =>
  values[name] === undefined ? [] : [`--${name}`, values[name]];

function run(...command) {
  const { status, error } = spawnSync(process.execPath, command, {
    stdio: "inherit",
  });
  if (error) throw error;
  return status === 0;
}

const blender = (...command) => run("art/run-blender.mjs", ...command);

/** What the sets still need, as art/bake.py sees it: one record per set. */
function planned() {
  const { status, stdout, stderr, error } = spawnSync(
    process.execPath,
    [
      "art/run-blender.mjs",
      "art/bake.py",
      "plan",
      "--set",
      values.all ? "all" : values.set,
      ...given("looks"),
      ...given("samples"),
      ...given("size"),
      ...(values.melt ? ["--melt"] : []),
    ],
    { encoding: "utf8" },
  );
  if (error) throw error;
  if (status !== 0) throw new Error(`No plan:\n${stdout}${stderr}`);
  const lines = stdout.split(/\r?\n/);
  for (const line of lines)
    if (line.includes(" has to be staged: ")) console.log(line);
  return lines
    .filter((line) => line.startsWith("PLAN "))
    .map((line) => JSON.parse(line.slice("PLAN ".length)));
}

function askCard(query) {
  const { status, stdout, stderr, error } = spawnSync(
    "nvidia-smi",
    [query, "--format=csv,noheader,nounits"],
    { encoding: "utf8" },
  );
  if (error) throw error;
  if (status !== 0) throw new Error(`nvidia-smi failed: ${stderr}`);
  return stdout.trim();
}

/** Why a bake should not start now, or null. */
function obstacle() {
  const free = freemem() / 1e9;
  if (free < LEAST_FREE_GB)
    return `only ${free.toFixed(1)} of ${LEAST_FREE_GB} GB of memory are free`;
  const job = askCard("--query-compute-apps=process_name")
    .split(/\r?\n/)
    .find((path) => GPU_JOBS.test(path.split(/[\\/]/).at(-1) ?? ""));
  if (job) return `${job.trim()} is using the graphics card`;
  const used = Number(askCard("--query-gpu=memory.used"));
  return used > BUSY_CARD_MB
    ? `${used} MB of the graphics card are taken`
    : null;
}

async function untilFree() {
  for (let reason = obstacle(); reason; reason = obstacle()) {
    console.log(
      `${new Date().toLocaleTimeString("en-GB")} waiting ${WAIT_MINUTES} minutes: ${reason}`,
    );
    await pause(WAIT_MINUTES * 60_000);
  }
}

async function bake(step, set, ...more) {
  await untilFree();
  return blender("art/bake.py", step, "--set", set, ...more);
}

/** True when every asked look of the set is baked and its files are written. */
async function finish({ set, stage, looks, asked }) {
  for (const look of asked)
    if (!looks.includes(look))
      console.log(`Skipped: ${set} ${look} is baked already`);
  if (stage) {
    const settings = [...given("samples"), ...given("size")];
    if (values.melt) settings.push("--melt");
    if (!(await bake("stage", set, ...settings))) return false;
  }
  let whole = true;
  for (const look of looks)
    whole = (await bake("look", set, "--looks", look)) && whole;
  if (!whole) return false;
  const exported = blender(
    "art/export.py",
    "--set",
    set,
    "--looks",
    asked.join(","),
    ...given("quality"),
  );
  // The files are there even when one is over its share.
  const formatted = run(
    "node_modules/@biomejs/biome/bin/biome",
    "format",
    "--write",
    `public/scene/${set}`,
  );
  return exported && formatted;
}

const failed = [];
// One bad set should not cost a night: the others go on.
for (const todo of planned()) if (!(await finish(todo))) failed.push(todo.set);
if (failed.length > 0) {
  console.error(`Not finished: ${failed.join(", ")}`);
  process.exitCode = 1;
}
