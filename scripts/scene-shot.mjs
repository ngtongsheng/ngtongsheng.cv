// Usage: pnpm scene:shot <url> <out.jpg|out.png> [--hour 13] [--width 1920] [--height 1080]
//        [--wait 14000] [--turn 90] [--zoom 3] [--ask "text"] [--series 20 --every 400] [--hide-chat] [--uncapped]
//        [--sharp] [--still] [--phone] [--play "up:3,up+left:2"]
// Screenshots a page in headless Chrome on the real GPU and reports fps, draw calls, the quality tier and console
// errors, and what was loaded from /scene/. After the wait, --turn drags the island that many degrees further round,
// counter-clockwise from above (--turn=-90 goes the other way), then --zoom presses "Zoom in" that many times; the page
// starts one step in, so eight reach the nearest place. After a zoom it waits for the sharp pictures and reports the slowest frames meanwhile.
// --sharp zooms in and back out, for the picture from the start with sharp pictures. None of these work at a fixed
// camera (?view=), which gets sharp pictures by itself. --still asks for reduced motion: the island does not turn. --ask then types into the chat box and submits;
// the camera stays where it is, and on /scene-preview nothing is sent, only the answering motion starts. --series
// writes numbered frames, out-01.jpg and so on, before it measures. --uncapped lifts the 60 Hz limit, so the
// milliseconds per frame show what a frame really costs.
// --play presses Play and holds arrow keys for so many seconds each: up, down, left and
// right, joined by "+"; "none" lets go of all. The camera flies to the rider first, and he steers
// after that: begin with "none:2.5". The picture is taken with the last keys still held, before the measuring,
// and the frames of --series on the way.
// --phone stands in for a phone: 412x915 at pixel ratio 2.625, touch screen, processor slowed four times.
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, parse } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs } from "node:util";

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    hour: { type: "string" },
    width: { type: "string" },
    height: { type: "string" },
    wait: { type: "string", default: "14000" },
    turn: { type: "string", default: "0" },
    zoom: { type: "string", default: "0" },
    ask: { type: "string" },
    series: { type: "string", default: "1" },
    every: { type: "string", default: "400" },
    "hide-chat": { type: "boolean", default: false },
    uncapped: { type: "boolean", default: false },
    sharp: { type: "boolean", default: false },
    still: { type: "boolean", default: false },
    phone: { type: "boolean", default: false },
    play: { type: "string" },
  },
});
const [url, out] = positionals;
if (url === undefined || out === undefined) {
  console.error(
    "Usage: pnpm scene:shot <url> <out> [--hour h] [--width px] [--height px] [--wait ms] [--turn degrees] [--zoom steps] [--ask text] [--series n --every ms] [--hide-chat] [--uncapped] [--sharp] [--still] [--phone] [--play keys:seconds,…]",
  );
  process.exit(2);
}

/** Pixels that turn a press into a drag; src/scene/island-gestures.ts asks for 4. */
const START_DRAG = 6;
const PHONE = { width: 412, height: 915, ratio: 2.625, slowdown: 4 };
const DESKTOP = { width: 1920, height: 1080, ratio: 1 };
const screen = values.phone ? PHONE : DESKTOP;

function numberOption(name, fallback) {
  const value = Number(values[name] ?? fallback);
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

// What the page took from /scene/, unpacked: the files of a look, as scene:size counts them, apart from the manifests, and
// how many pictures of each size. A computer starts with half the width and a phone with a quarter.
const LOADED = `(() => {
  const sizes = new Map();
  const asked = [];
  for (const { name, decodedBodySize } of performance.getEntriesByType("resource")) {
    const { pathname } = new URL(name);
    if (!pathname.startsWith("/scene/")) continue;
    sizes.set(pathname, decodedBodySize);
    asked.push(pathname);
  }
  const files = [...sizes].filter(([path]) => !path.endsWith(".json"));
  const pictures = {};
  for (const [path] of files) {
    const size = /(?:solid|ground|movers)(?:-(half|quarter))?\\./.exec(path);
    if (size) pictures[size[1] ?? "full"] = (pictures[size[1] ?? "full"] ?? 0) + 1;
  }
  const sum = (list) => list.reduce((total, [, size]) => total + size, 0);
  return {
    pictures,
    twice: asked.filter((path, i) => asked.indexOf(path) !== i),
    bytes: sum(files),
    manifestBytes: sum([...sizes]) - sum(files),
  };
})()`;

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

// Until the canvas says that its pictures are sharp: how long that took and the longest times between two frames.
const SHARPENED = `new Promise((resolve) => {
  const canvas = document.querySelector("canvas[data-pictures]");
  const start = performance.now();
  const frames = [];
  let last = start;
  const tick = (now) => {
    frames.push(Math.round(now - last));
    last = now;
    const done = canvas?.dataset.pictures === "sharp";
    if (!done && now - start < 60000) return requestAnimationFrame(tick);
    resolve({ done, ms: Math.round(now - start), slowestFrames: frames.sort((a, b) => b - a).slice(0, 5) });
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

const width = numberOption("width", screen.width);
const height = numberOption("height", screen.height);
const wait = numberOption("wait");
const series = numberOption("series");
const every = numberOption("every");
const hour = values.hour === undefined ? undefined : numberOption("hour");
const zoom = Math.round(numberOption("zoom")) || (values.sharp ? 1 : 0);
const turn = Number(values.turn);
if (!Number.isFinite(turn)) {
  throw new Error(`--turn must be a number, got ${values.turn}`);
}

const ARROWS = {
  up: { code: "ArrowUp", windowsVirtualKeyCode: 38 },
  down: { code: "ArrowDown", windowsVirtualKeyCode: 40 },
  left: { code: "ArrowLeft", windowsVirtualKeyCode: 37 },
  right: { code: "ArrowRight", windowsVirtualKeyCode: 39 },
};

/** The parts of a drive: which arrow keys are held, and for how many milliseconds. */
function driveParts(text) {
  return text.split(",").map((part) => {
    const [names = "", seconds] = part.split(":");
    const keys = names === "none" ? [] : names.split("+");
    const ms = Number(seconds) * 1000;
    if (keys.some((key) => !Object.hasOwn(ARROWS, key)) || !(ms > 0))
      throw new Error(`--play cannot read "${part}"`);
    return { keys, ms };
  });
}
const drive = values.play === undefined ? null : driveParts(values.play);

async function writePicture(path) {
  const { data } = await send("Page.captureScreenshot", {
    format: path.endsWith(".png") ? "png" : "jpeg",
    ...(path.endsWith(".png") ? {} : { quality: 88 }),
  });
  await writeFile(path, Buffer.from(data, "base64"));
}

async function writeSeries() {
  const { dir, name, ext } = parse(out);
  const start = performance.now();
  for (let frame = 0; frame < series; frame++) {
    await sleep(Math.max(0, start + frame * every - performance.now()));
    const number = String(frame + 1).padStart(2, "0");
    await writePicture(join(dir, `${name}-${number}${ext}`));
  }
}

// The page does not expose its scene, so it is moved as a visitor would: by dragging and by the buttons.
async function move() {
  const { result } = await send("Runtime.evaluate", {
    expression: `document.querySelector('[aria-label="Zoom in"]') !== null`,
    returnByValue: true,
  });
  if (!result.value) throw new Error("The page has no zoom buttons");
  // A drag across the whole picture is half a turn, so each one stays within a quarter of the width.
  const drags = Math.ceil(Math.abs(turn) / 45);
  const y = Math.round(height * 0.2);
  for (let drag = 0; drag < drags; drag++) {
    const across = (-turn / drags / 180) * width;
    const from = (width - across) / 2;
    const mouse = (type, x) =>
      send("Input.dispatchMouseEvent", {
        type,
        x,
        y,
        button: "left",
        buttons: type === "mouseReleased" ? 0 : 1,
        clickCount: 1,
      });
    await mouse("mousePressed", from - START_DRAG * Math.sign(across));
    // The first move only tells the page that this is a drag and not a click.
    await mouse("mouseMoved", from);
    await mouse("mouseMoved", from + across);
    await mouse("mouseReleased", from + across);
  }
  const press = (label, times) =>
    send("Runtime.evaluate", {
      expression: `for (let step = 0; step < ${times}; step++) document.querySelector('[aria-label="${label}"]').click();`,
    });
  await press("Zoom in", zoom);
  let sharpened = null;
  if (zoom > 0) {
    const { result } = await send("Runtime.evaluate", {
      expression: SHARPENED,
      awaitPromise: true,
      returnByValue: true,
    });
    sharpened = result.value;
    if (values.sharp) await press("Zoom out", zoom);
  }
  // The camera eases to where it was sent.
  await sleep(1000);
  return sharpened;
}

async function startPlaying() {
  const { result } = await send("Runtime.evaluate", {
    expression: `new Promise((resolve) => {
      document.querySelector("button.play")?.click();
      const start = performance.now();
      const look = () => {
        const playing = document.querySelector("canvas[data-playing]") !== null;
        if (playing || performance.now() - start > 10000) return resolve(playing);
        setTimeout(look, 50);
      };
      look();
    })`,
    awaitPromise: true,
    returnByValue: true,
  });
  if (!result.value) throw new Error("Play did not start");
}

async function holdKeys(parts) {
  const press = (type, key) =>
    send("Input.dispatchKeyEvent", {
      type,
      key: ARROWS[key].code,
      ...ARROWS[key],
    });
  let held = [];
  for (const { keys, ms } of parts) {
    for (const key of held) if (!keys.includes(key)) await press("keyUp", key);
    for (const key of keys)
      if (!held.includes(key)) await press("rawKeyDown", key);
    held = keys;
    await sleep(ms);
  }
}

async function ask(text) {
  const { result } = await send("Runtime.evaluate", {
    expression: `document.querySelector(".talk form input:not([type=file])")?.focus();
      document.activeElement?.tagName === "INPUT"`,
    returnByValue: true,
  });
  if (!result.value) throw new Error("The page has no chat box");
  await send("Input.insertText", { text });
  const enter = { key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 };
  await send("Input.dispatchKeyEvent", {
    type: "keyDown",
    text: "\r",
    ...enter,
  });
  await send("Input.dispatchKeyEvent", { type: "keyUp", ...enter });
}

const profileDir = await mkdtemp(join(tmpdir(), "scene-shot-"));
const chrome = spawn(
  CHROME,
  [
    "--headless=new",
    "--mute-audio",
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
    deviceScaleFactor: screen.ratio,
    mobile: values.phone,
  });
  if (values.phone) {
    await send("Emulation.setTouchEmulationEnabled", {
      enabled: true,
      maxTouchPoints: 5,
    });
    await send("Emulation.setCPUThrottlingRate", { rate: PHONE.slowdown });
  }
  if (values.still) {
    await send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    });
  }
  await send("Page.addScriptToEvaluateOnNewDocument", {
    source: COUNT_DRAWS + (hour === undefined ? "" : freezeHour(hour)),
  });
  const { errorText } = await send("Page.navigate", { url });
  if (errorText) throw new Error(`Cannot open ${url}: ${errorText}`);
  await sleep(wait);
  const sharpened = turn !== 0 || zoom !== 0 ? await move() : null;
  if (values.ask !== undefined) await ask(values.ask);
  if (values["hide-chat"]) {
    // Set through the CSSOM, which the page's Content-Security-Policy allows.
    await send("Runtime.evaluate", {
      expression: `for (const el of document.querySelectorAll(".talk, .notice")) el.style.visibility = "hidden";`,
    });
    await sleep(500);
  }
  if (drive) await startPlaying();
  await Promise.all([
    drive ? holdKeys(drive) : null,
    series > 1 ? writeSeries() : null,
  ]);
  if (drive && series <= 1) await writePicture(out);
  const { result } = await send("Runtime.evaluate", {
    expression: MEASURE,
    awaitPromise: true,
    returnByValue: true,
  });
  if (!drive && series <= 1) await writePicture(out);
  const loaded = await send("Runtime.evaluate", {
    expression: LOADED,
    returnByValue: true,
  });
  const scene = loaded.result.value;
  console.log(
    JSON.stringify({ ...result.value, scene, sharpened, errors }, null, 2),
  );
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
