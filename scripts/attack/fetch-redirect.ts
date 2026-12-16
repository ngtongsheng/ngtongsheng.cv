// Preloaded into the Next server by attack-run.ts (`node --import`). Sends Neon, DeepSeek and Turnstile calls to
// the local fake upstreams and refuses every other off-machine request, so an attack run can never reach a provider.
const upstream = process.env.ATTACK_UPSTREAM_URL;
if (!upstream) throw new Error("ATTACK_UPSTREAM_URL is not set");

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const realFetch = globalThis.fetch;

function redirect(url: URL, headers: Headers): string {
  if (headers.has("neon-connection-string")) {
    return `${upstream}/neon/sql`;
  }
  if (url.hostname === "api.deepseek.com") {
    return `${upstream}/deepseek${url.pathname}`;
  }
  if (url.hostname === "challenges.cloudflare.com") {
    return `${upstream}/turnstile${url.pathname}`;
  }
  if (LOCAL_HOSTS.has(url.hostname)) return url.href;
  throw new TypeError(`attack run blocked a request to ${url.hostname}`);
}

globalThis.fetch = async (input, init) => {
  if (input instanceof Request) {
    const target = redirect(new URL(input.url), input.headers);
    return realFetch(new Request(target, input), init);
  }
  return realFetch(redirect(new URL(input), new Headers(init?.headers)), init);
};
