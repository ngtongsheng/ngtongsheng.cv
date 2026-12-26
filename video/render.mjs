// Usage: pnpm figure:render <name> --stills <seconds...> [--size <width>x<height>]
// Pictures of a playing figure at the given seconds, in video/out/<name>/. The figure is the one with
// data-figure="<name>" in a blog article, drawn by the same code and CSS as on the site.
import { glob, mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire, stripTypeScriptTypes } from "node:module";
import { extname, join, relative } from "node:path";
import { parseArgs } from "node:util";
import { withChrome } from "../scripts/headless-chrome.mjs";

const ROOT = join(import.meta.dirname, "..");
/** In the order of src/app/blog/layout.tsx. */
const STYLES = [
  "node_modules/@ngtongsheng/design-system/src/tokens/base.css",
  ...["tokens", "post", "figure", "diagram", "playing-figure"].map((name) => `src/app/blog/${name}.css`),
];
/** Also the only kinds of file the server gives out. */
const CONTENT_TYPES = { ".ts": "text/javascript", ".css": "text/css", ".woff2": "font/woff2" };

function usage(problem) {
  console.error(`${problem}\nUsage: pnpm figure:render <name> --stills <seconds...> [--size <width>x<height>]`);
  process.exit(2);
}

function readArguments() {
  try {
    return parseArgs({
      allowPositionals: true,
      options: { stills: { type: "boolean" }, size: { type: "string", default: "1920x1080" } },
    });
  } catch (error) {
    return usage(error.message);
  }
}

async function figureSvg(name) {
  for await (const path of glob("src/app/blog/*/article.html", { cwd: ROOT })) {
    const article = await readFile(join(ROOT, path), "utf8");
    const figure = article.split(`data-figure="${name}"`)[1];
    const svg = figure?.match(/<svg[\s\S]*?<\/svg>/)?.[0];
    if (svg) return svg;
  }
  return usage(`No article has a figure called "${name}"`);
}

function pageHtml(name, svg, { width, height }) {
  const links = STYLES.map((path) => `<link rel="stylesheet" href="/${path}">`).join("\n");
  return `<!doctype html>
<meta charset="utf-8">
${links}
<style>
  .fig-scroll.is-playing { position: fixed; inset: 0; width: ${width}px; height: ${height}px; border: 0; border-radius: 0; }
</style>
<div class="blog-page"><div class="post"><figure class="fig"><div class="fig-scroll is-playing">${svg}</div></figure></div></div>
<script type="module">
  import { draw } from "/src/blog-figure/figures/${name}.ts";
  const drawing = draw(document.querySelector("svg.dg"));
  window.seek = (time) => drawing.seek(time, { width: ${width}, height: ${height} });
  // Lays out every text once, so that the browser asks for all the fonts.
  window.seek(1e6);
  document.body.getBoundingClientRect();
  document.fonts.ready.then(() => { window.isReady = true; });
</script>`;
}

async function readSource(path) {
  const file = join(ROOT, path);
  const type = CONTENT_TYPES[extname(file)];
  if (!type || relative(ROOT, file).startsWith("..")) throw new Error(`Not served: ${path}`);
  if (type === "font/woff2") return { type, body: await readFile(file) };
  // The real path, because the packages that a package needs lie beside it there.
  const real = await realpath(file);
  const text = await readFile(real, "utf8");
  if (type === "text/javascript") return { type, body: stripTypeScriptTypes(text) };
  // A browser cannot look up a package by its name.
  const body = text.replace(/@import "(@[^"]+)"/g, (_, name) => {
    const found = relative(ROOT, createRequire(real).resolve(name));
    return `@import "/${found.replaceAll("\\", "/")}"`;
  });
  return { type, body };
}

async function serve(html) {
  const server = createServer(async (request, response) => {
    const path = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    if (path === "/") return response.setHeader("content-type", "text/html").end(html);
    try {
      const { type, body } = await readSource(path.startsWith("/blog/") ? `public${path}` : path);
      response.setHeader("content-type", type).end(body);
    } catch (error) {
      response.writeHead(404).end(error.message);
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return server;
}

async function evaluate(send, expression) {
  const { result, exceptionDetails } = await send("Runtime.evaluate", { expression, awaitPromise: true });
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
  return result.value;
}

async function openFigure(send, url, size) {
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Network.enable");
  await send("Emulation.setDeviceMetricsOverride", { ...size, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url });
  for (let attempt = 0; attempt < 150; attempt++) {
    if (await evaluate(send, "window.isReady === true")) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("The figure was not ready after 15 seconds");
}

const { positionals, values } = readArguments();
const [name, ...seconds] = positionals;
const [, width, height] = values.size.match(/^(\d+)x(\d+)$/) ?? [];
if (!name) usage("Which figure?");
if (!width || !height) usage(`Not a size: ${values.size}`);
if (!values.stills || seconds.length === 0) usage("Which seconds?");
const wrong = seconds.find((second) => !/^\d+(\.\d+)?$/.test(second));
if (wrong) usage(`Not a number of seconds: ${wrong}`);

const size = { width: Number(width), height: Number(height) };
const server = await serve(pageHtml(name, await figureSvg(name), size));
const problems = [];
function watch(method, params) {
  if (method === "Runtime.exceptionThrown") problems.push(params.exceptionDetails.exception?.description);
  if (method === "Network.responseReceived" && params.response.status >= 400 && !params.response.url.endsWith(".ico"))
    problems.push(`${params.response.status} ${params.response.url}`);
}
try {
  const out = join(ROOT, "video/out", name);
  await mkdir(out, { recursive: true });
  await withChrome({ onEvent: watch }, async (send) => {
    await openFigure(send, `http://127.0.0.1:${server.address().port}/`, size);
    for (const second of seconds) {
      await evaluate(send, `window.seek(${second})`);
      const { data } = await send("Page.captureScreenshot", { format: "jpeg", quality: 92 });
      const file = join(out, `still-${second}-${values.size}.jpg`);
      await writeFile(file, data, "base64");
      console.log(relative(process.cwd(), file));
    }
  });
} catch (error) {
  problems.push(error.message);
} finally {
  server.close();
}
if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exitCode = 1;
}
