// Cloudflare Turnstile through its plain script, loaded only when the visitor first sends a message.
const SCRIPT_URL =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

type RenderOptions = {
  sitekey: string;
  appearance: "interaction-only";
  callback: (token: string) => void;
  "error-callback": () => void;
  "expired-callback": () => void;
  "timeout-callback": () => void;
};

type Turnstile = {
  render(container: HTMLElement, options: RenderOptions): string | undefined;
  remove(widgetId: string): void;
};

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

let loading: Promise<Turnstile> | undefined;

function loadTurnstile(): Promise<Turnstile> {
  loading ??= new Promise<Turnstile>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () =>
      window.turnstile
        ? resolve(window.turnstile)
        : reject(new Error("Turnstile missing"));
    script.onerror = () => reject(new Error("Turnstile did not load"));
    document.head.append(script);
  }).catch((error: unknown) => {
    // Lets the next attempt try loading again.
    loading = undefined;
    throw error;
  });
  return loading;
}

/**
 * Runs the check in the container (it only shows itself if Cloudflare wants the visitor to click).
 * Resolves with a single-use token, or null when the check failed or could not run.
 */
export async function runBotCheck(
  container: HTMLElement,
): Promise<string | null> {
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  if (!siteKey) return null;
  let turnstile: Turnstile;
  try {
    turnstile = await loadTurnstile();
  } catch {
    return null;
  }
  return new Promise((resolve) => {
    let widgetId: string | undefined;
    const finish = (token: string | null) => {
      if (widgetId !== undefined) turnstile.remove(widgetId);
      resolve(token);
    };
    widgetId = turnstile.render(container, {
      sitekey: siteKey,
      appearance: "interaction-only",
      callback: (token) => finish(token),
      "error-callback": () => finish(null),
      "expired-callback": () => finish(null),
      "timeout-callback": () => finish(null),
    });
    if (widgetId === undefined) resolve(null);
  });
}
