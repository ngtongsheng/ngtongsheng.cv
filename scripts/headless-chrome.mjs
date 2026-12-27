// Headless Chrome for the picture scripts: a throwaway profile, muted, and always closed.
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";

async function pageSocketUrl(profileDir) {
  for (let attempt = 0; attempt < 50; attempt++) {
    await sleep(200);
    try {
      // Chrome writes the port it picked into the profile once it is listening.
      const [port] = (await readFile(join(profileDir, "DevToolsActivePort"), "utf8")).split("\n");
      const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      const page = targets.find((target) => target.type === "page");
      if (page) return page.webSocketDebuggerUrl;
    } catch (error) {
      if (attempt === 49) throw error;
    }
  }
  throw new Error("Chrome opened no page");
}

/** The DevTools call for one page. */
export async function connect(socketUrl, onEvent) {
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
  socket.onclose = () => {
    for (const call of pending.values()) call.reject(new Error("The page has closed"));
    pending.clear();
  };
  return (method, params = {}) =>
    new Promise((resolve, reject) => {
      pending.set(++lastId, { resolve, reject });
      socket.send(JSON.stringify({ id: lastId, method, params }));
    });
}

/** Opens one page and hands `use` the DevTools call for it; Chrome is closed however `use` ends. */
export async function withChrome({ args = [], onEvent = () => {} }, use) {
  const profileDir = await mkdtemp(join(tmpdir(), "shot-"));
  const chrome = spawn(
    CHROME,
    [
      "--headless=new",
      "--mute-audio",
      "--remote-debugging-port=0",
      `--user-data-dir=${profileDir}`,
      "--hide-scrollbars",
      ...args,
      "about:blank",
    ],
    { stdio: "ignore" },
  );
  const chromeExit = new Promise((resolve) => chrome.once("exit", resolve));
  let send;
  try {
    send = await connect(await pageSocketUrl(profileDir), onEvent);
    return await use(send);
  } finally {
    // Chrome drops the socket as it closes, so the reply may never come.
    send?.("Browser.close");
    await Promise.race([chromeExit, sleep(3000, undefined, { ref: false })]);
    chrome.kill();
    await rm(profileDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
}
