// Usage: pnpm scene:shot <url> <out.jpg|out.png> [--hour 13] [--width 1920] [--height 1080]
//        [--wait 14000] [--hide-chat] [--uncapped]
// Screenshots a page in headless Chrome on the real GPU and reports fps, draw calls, the quality tier and console
// errors. --uncapped lifts the 60 Hz limit, so the milliseconds per frame show what a frame really costs.
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs } from "node:util";

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    hour: { type: "string" },
    width: { type: "string", default: "1920" },
    height: { type: "string", default: "1080" },
    wait: { type: "string", default: "14000" },
    "hide-chat": { type: "boolean", default: false },
    uncapped: { type: "boolean", default: false },
  },
});
const [url, out] = positionals;
if (url === undefined || out === undefined) {
  console.error(
    "Usage: pnpm scene:shot <url> <out> [--hour h] [--width px] [--height px] [--wait ms] [--hide-chat] [--uncapped]",
  );
  process.exit(2);
}

function numberOption(name) {
  const value = Number(values[name]);
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`--${name} must be a number, got ${values[name]}`);
  }
  return value;
}

// The page does not expose its renderer, so draw calls are counted at the WebGL boundary.
const COUNT_DRAWS = `{
  window.__draws = 0;
  const prototype = WebGL2RenderingContext.prototype;
  for (const name of ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced", "drawRangeElements"]) {
    const draw = prototype[name];
    prototype[name] = function (...args) {
      window.__draws++;
      return draw.apply(this, args);
    };
  }
}`;

const freezeHour = (hour) => `{
  Date.prototype.getHours = () => ${Math.floor(hour)};
  Date.prototype.getMinutes = () => ${Math.round((hour % 1) * 60)};
}`;

const MEASURE = `new Promise((resolve) => {
  const draws = [];
  let frames = 0;
  const start = performance.now();
  window.__draws = 0;
  const tick = () => {
    frames++;
    if (window.__draws > 0) draws.push(window.__draws);
    window.__draws = 0;
    const elapsed = performance.now() - start;
    if (elapsed < 2000) return requestAnimationFrame(tick);
    draws.sort((a, b) => a - b);
    const gl = document.createElement("canvas").getContext("webgl2");
    const info = gl?.getExtension("WEBGL_debug_renderer_info");
    resolve({
      fps: Math.round((frames * 1000) / elapsed),
      msPerFrame: Number((elapsed / frames).toFixed(2)),
      tier: document.querySelector("canvas[data-tier]")?.dataset.tier ?? null,
      drawCalls: draws[draws.length >> 1] ?? null,
      canvases: [...document.querySelectorAll("canvas")].map((c) => c.width + "x" + c.height),
      gpu: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : null,
    });
  };
  requestAnimationFrame(tick);
})`;

async function pageSocketUrl(profileDir) {
  for (let attempt = 0; attempt < 50; attempt++) {
    await sleep(200);
    try {
      // Chrome writes the port it picked into the profile once it is listening.
      const [port] = (
        await readFile(join(profileDir, "DevToolsActivePort"), "utf8")
      ).split("\n");
      const targets = await (
        await fetch(`http://127.0.0.1:${port}/json`)
      ).json();
      const page = targets.find((target) => target.type === "page");
      if (page) return page.webSocketDebuggerUrl;
    } catch (error) {
      if (attempt === 49) throw error;
    }
  }
  throw new Error("Chrome opened no page");
}

async function connect(socketUrl, onEvent) {
  const socket = new WebSocket(socketUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = () => reject(new Error("Cannot reach Chrome"));
  });
  const pending = new Map();
  let lastId = 0;
  socket.onmessage = (message) => {
    const data = JSON.parse(message.data);
    if (data.method) return onEvent(data.method, data.params);
    const call = pending.get(data.id);
    pending.delete(data.id);
    if (data.error) call?.reject(new Error(data.error.message));
    else call?.resolve(data.result);
  };
  return (method, params = {}) =>
    new Promise((resolve, reject) => {
      pending.set(++lastId, { resolve, reject });
      socket.send(JSON.stringify({ id: lastId, method, params }));
    });
}

const errors = [];
function collectErrors(method, params) {
  if (method === "Runtime.consoleAPICalled" && params.type === "error") {
    errors.push(
      params.args.map((arg) => arg.description ?? arg.value).join(" "),
    );
  } else if (method === "Runtime.exceptionThrown") {
    const { exception, text } = params.exceptionDetails;
    errors.push(exception?.description ?? text);
  } else if (method === "Log.entryAdded" && params.entry.level === "error") {
    const { text, url: source } = params.entry;
    errors.push(source ? `${text} (${source})` : text);
  }
}

const width = numberOption("width");
const height = numberOption("height");
const wait = numberOption("wait");
const hour = values.hour === undefined ? undefined : numberOption("hour");

const profileDir = await mkdtemp(join(tmpdir(), "scene-shot-"));
const chrome = spawn(
  CHROME,
  [
    "--headless=new",
    "--remote-debugging-port=0",
    `--user-data-dir=${profileDir}`,
    "--use-angle=d3d11",
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--hide-scrollbars",
    ...(values.uncapped
      ? ["--disable-gpu-vsync", "--disable-frame-rate-limit"]
      : []),
    "about:blank",
  ],
  { stdio: "ignore" },
);
const chromeExit = new Promise((resolve) => chrome.once("exit", resolve));

let send;
try {
  send = await connect(await pageSocketUrl(profileDir), collectErrors);
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Log.enable");
  await send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await send("Page.addScriptToEvaluateOnNewDocument", {
    source: COUNT_DRAWS + (hour === undefined ? "" : freezeHour(hour)),
  });
  const { errorText } = await send("Page.navigate", { url });
  if (errorText) throw new Error(`Cannot open ${url}: ${errorText}`);
  await sleep(wait);
  if (values["hide-chat"]) {
    // Set through the CSSOM, which the page's Content-Security-Policy allows.
    await send("Runtime.evaluate", {
      expression: `for (const el of document.querySelectorAll(".talk, .notice")) el.style.visibility = "hidden";`,
    });
    await sleep(500);
  }
  const { result } = await send("Runtime.evaluate", {
    expression: MEASURE,
    awaitPromise: true,
    returnByValue: true,
  });
  const { data } = await send("Page.captureScreenshot", {
    format: out.endsWith(".png") ? "png" : "jpeg",
    ...(out.endsWith(".png") ? {} : { quality: 88 }),
  });
  await writeFile(out, Buffer.from(data, "base64"));
  console.log(JSON.stringify({ ...result.value, errors }, null, 2));
} finally {
  // Chrome drops the socket as it closes, so the reply may never come.
  send?.("Browser.close");
  await Promise.race([chromeExit, sleep(3000, undefined, { ref: false })]);
  chrome.kill();
  await rm(profileDir, {
    recursive: true,
    force: true,
    maxRetries: 10,
    retryDelay: 200,
  });
}
