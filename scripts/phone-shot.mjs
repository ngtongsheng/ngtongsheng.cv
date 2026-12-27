// Usage: pnpm phone:shot <url> <out.jpg|out.png> [--limit 90000] [--stay 0] [--away 0]
// Shows a page in Chrome on an Android phone connected by USB, saves the picture of that tab and reports fps, tier,
// graphics chip, errors, warnings, failed requests and the marks of the island. It opens a tab of its own, touches no
// other and closes it. A localhost address reaches this computer through the cable, and counts as secure there.
// It waits until the island is there or has failed, --limit milliseconds at most. --stay then watches it for so
// many milliseconds, and --away covers it with a second own tab for that long, before the picture is taken.
// adb is taken from ADB, or from where winget puts it.
import { execFile } from "node:child_process";
import { existsSync, globSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs, promisify } from "node:util";
import { connect } from "./headless-chrome.mjs";
import { COUNT_DRAWS, collectErrors, errors, MEASURE } from "./scene-measure.mjs";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    limit: { type: "string", default: "90000" },
    stay: { type: "string", default: "0" },
    away: { type: "string", default: "0" },
  },
});
const [url, out] = positionals;
if (url === undefined || out === undefined) {
  console.error("Usage: pnpm phone:shot <url> <out> [--limit ms] [--stay ms] [--away ms]");
  process.exit(2);
}
const [limit, stay, away] = ["limit", "stay", "away"].map((name) => {
  const value = Number(values[name]);
  if (!Number.isFinite(value) || value < 0) throw new Error(`--${name} must be a number, got ${values[name]}`);
  return value;
});

function findAdb() {
  if (process.env.ADB) return process.env.ADB;
  const packages = join(process.env.LOCALAPPDATA ?? "", "Microsoft/WinGet/Packages");
  const [folder] = globSync("Google.PlatformTools_*", { cwd: packages });
  const program = folder && join(packages, folder, "platform-tools/adb.exe");
  return program && existsSync(program) ? program : "adb";
}
const program = findAdb();
const run = promisify(execFile);
/** Errors of adb can name the phone's serial number, so they are not passed on. */
async function adb(...args) {
  try {
    return (await run(program, args)).stdout.trim();
  } catch {
    throw new Error(`adb ${args[0]} failed. Is one phone connected, unlocked and allowed?`);
  }
}

const warnings = [];
const failed = [];
const requests = new Map();
function collect(method, params) {
  collectErrors(method, params);
  if (method === "Runtime.consoleAPICalled" && params.type === "warning") {
    warnings.push(params.args.map((arg) => arg.description ?? arg.value).join(" "));
  } else if (method === "Network.requestWillBeSent") {
    requests.set(params.requestId, params.request.url);
  } else if (method === "Network.loadingFailed") {
    failed.push(`${requests.get(params.requestId)}: ${params.errorText}`);
  } else if (method === "Inspector.targetCrashed") {
    errors.push("The tab crashed");
  }
}

// The loss of a context does not bubble, but it can be caught on the way down. Also counts how often the tab was hidden.
const WATCH = `{
  window.__lost = [];
  window.__timesHidden = 0;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) window.__timesHidden++;
  });
  document.addEventListener("webglcontextlost", (event) => {
    window.__lost.push(Math.round(performance.now()) + " ms: " + (event.statusMessage || "no reason given"));
  }, true);
}`;

const MARKS = `(() => {
  const island = document.querySelector(".island");
  const canvas = island?.querySelector("canvas");
  return {
    ready: canvas?.dataset.ready !== undefined,
    failed: island?.dataset.failed ?? null,
    pictures: canvas?.dataset.pictures ?? null,
    lost: window.__lost,
    timesHidden: window.__timesHidden,
    ms: Math.round(performance.now()),
  };
})()`;

const local = new URL(url);
const reversed = ["localhost", "127.0.0.1"].includes(local.hostname) ? `tcp:${local.port || 80}` : null;
const port = await adb("forward", "tcp:0", "localabstract:chrome_devtools_remote");
const devtools = `127.0.0.1:${port}`;
const own = [];
let browser;
/** Android stops Chrome when it is not on the screen, and then nothing answers. */
function answered(work, ms) {
  const tooLong = sleep(ms).then(() => {
    throw new Error("Chrome on the phone does not answer. Unlock the phone and bring Chrome to the front");
  });
  return Promise.race([work, tooLong]);
}
async function reachBrowser() {
  // Asked first, because a stopped Chrome would still open a tab later, with nobody left to close it.
  const answer = await answered(fetch(`http://${devtools}/json/version`), 10_000);
  const { pathname } = new URL((await answer.json()).webSocketDebuggerUrl);
  const call = await answered(
    connect(`ws://${devtools}${pathname}`, () => {}),
    10_000,
  );
  browser = (method, params) => answered(call(method, params), 10_000);
}
/** Not by /json/new, which Chrome 159 on Android refuses. */
async function openTab() {
  const { targetId } = await browser("Target.createTarget", { url: "about:blank" });
  own.push(targetId);
  return targetId;
}
const show = (targetId) => browser("Target.activateTarget", { targetId });

try {
  if (reversed) await adb("reverse", reversed, reversed);
  await reachBrowser();
  const tab = await openTab();
  const call = await answered(connect(`ws://${devtools}/devtools/page/${tab}`, collect), 10_000);
  const send = (method, params) => answered(call(method, params), 60_000);
  const evaluate = async (expression) => {
    const { result, exceptionDetails } = await send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  for (const domain of ["Page", "Runtime", "Log", "Network", "Inspector"]) await send(`${domain}.enable`);
  await send("Page.addScriptToEvaluateOnNewDocument", { source: COUNT_DRAWS + WATCH });
  await show(tab);
  const { errorText } = await send("Page.navigate", { url });
  if (errorText) throw new Error(`Cannot open ${url}: ${errorText}`);
  const start = performance.now();
  let marks = await evaluate(MARKS);
  while (!marks.ready && !marks.failed && performance.now() - start < limit) {
    await sleep(500);
    marks = await evaluate(MARKS);
  }
  const settledMs = marks.ms;
  // The island fades in.
  await sleep(2000 + stay);
  if (away > 0) {
    const cover = await openTab();
    await show(cover);
    await sleep(away);
    await show(tab);
    await sleep(2000);
  }
  const measured = await evaluate(MEASURE);
  const { data } = await send("Page.captureScreenshot", { format: out.endsWith(".png") ? "png" : "jpeg" });
  await writeFile(out, Buffer.from(data, "base64"));
  marks = await evaluate(MARKS);
  console.log(JSON.stringify({ ...measured, settledMs, marks, errors, warnings, failed }, null, 2));
} finally {
  for (const targetId of own) {
    await browser("Target.closeTarget", { targetId }).catch(() =>
      console.error("An own tab is still open on the phone"),
    );
  }
  if (reversed) await adb("reverse", "--remove", reversed).catch(() => {});
  await adb("forward", "--remove", `tcp:${port}`);
}
process.exit(0);
