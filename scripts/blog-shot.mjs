// Usage: pnpm blog:shot <base-url> <out-folder>
// Pictures of the blog list and of every post it lists, at a computer and a phone width, the whole page in pieces:
// <page>-<width>-01.jpg and so on. Prints each page's status, title, sideways overflow and console errors, and fails
// when a page does not answer 200. A server from `pnpm dev` lists drafts too.
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { withChrome } from "./headless-chrome.mjs";

const SCREENS = [
  { width: 1440, height: 900, mobile: false },
  { width: 390, height: 844, mobile: true },
];
/** Height of one picture, so that the text stays readable when the file is looked at. */
const PIECE = 1600;

const [base, out] = process.argv.slice(2);
if (base === undefined || out === undefined) {
  console.error("Usage: pnpm blog:shot <base-url> <out-folder>");
  process.exit(2);
}

let errors = [];
let status = null;
function watch(method, params) {
  if (method === "Network.responseReceived" && params.type === "Document") status = params.response.status;
  else if (method === "Runtime.exceptionThrown") {
    const { exception, text } = params.exceptionDetails;
    errors.push(exception?.description ?? text);
  } else if (method === "Log.entryAdded" && params.entry.level === "error") {
    const { text, url } = params.entry;
    errors.push(url ? `${text} (${url})` : text);
  }
}

async function evaluate(send, expression) {
  const { result } = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  return result.value;
}

async function shoot(send, path, screen) {
  errors = [];
  status = null;
  const { errorText } = await send("Page.navigate", { url: new URL(path, base).href });
  if (errorText) throw new Error(`Cannot open ${path}: ${errorText}`);
  await evaluate(
    send,
    `new Promise((done) => {
      // A lazy picture below the fold would never load for a whole-page shot.
      const pictures = () => [...document.images].map((image) => {
        image.loading = "eager";
        return image.decode().catch(() => {});
      });
      const ready = () => Promise.all([document.fonts.ready, ...pictures()]).then(() => done(true));
      document.readyState === "complete" ? ready() : addEventListener("load", ready);
    })`,
  );
  // Video posters arrive after the load event.
  await sleep(1500);
  const page = await evaluate(
    send,
    `({ title: document.title, height: document.documentElement.scrollHeight,
      overflow: document.documentElement.scrollWidth - innerWidth })`,
  );
  const name = path.split("/").at(-1);
  const pieces = Math.ceil(page.height / PIECE);
  for (let piece = 0; piece < pieces; piece++) {
    const y = piece * PIECE;
    const { data } = await send("Page.captureScreenshot", {
      format: "jpeg",
      quality: 85,
      captureBeyondViewport: true,
      clip: { x: 0, y, width: screen.width, height: Math.min(PIECE, page.height - y), scale: 1 },
    });
    const number = String(piece + 1).padStart(2, "0");
    await writeFile(join(out, `${name}-${screen.width}-${number}.jpg`), Buffer.from(data, "base64"));
  }
  console.log(
    JSON.stringify({
      path,
      width: screen.width,
      status,
      ...page,
      pieces,
      errors: [...new Set(errors.map((error) => error.slice(0, 200)))],
    }),
  );
  if (status !== 200) process.exitCode = 1;
}

await mkdir(out, { recursive: true });
await withChrome({ onEvent: watch }, async (send) => {
  for (const domain of ["Page", "Runtime", "Log", "Network"]) await send(`${domain}.enable`);
  for (const screen of SCREENS) {
    await send("Emulation.setDeviceMetricsOverride", { ...screen, deviceScaleFactor: 1 });
    await shoot(send, "/blog", screen);
    const posts = await evaluate(send, `[...document.querySelectorAll("a.blog-row")].map((a) => a.pathname)`);
    if (posts.length === 0) throw new Error("The blog list has no posts");
    for (const post of posts) await shoot(send, post, screen);
  }
});
