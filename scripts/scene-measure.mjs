// What the picture scripts read from a page with the island, in headless Chrome and on a phone.

// The page does not expose its renderer, so draw calls are counted at the WebGL boundary.
export const COUNT_DRAWS = `{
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

export const MEASURE = `new Promise((resolve) => {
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

export const errors = [];
export function collectErrors(method, params) {
  if (method === "Runtime.consoleAPICalled" && params.type === "error") {
    errors.push(params.args.map((arg) => arg.description ?? arg.value).join(" "));
  } else if (method === "Runtime.exceptionThrown") {
    const { exception, text } = params.exceptionDetails;
    errors.push(exception?.description ?? text);
  } else if (method === "Log.entryAdded" && params.entry.level === "error") {
    const { text, url: source } = params.entry;
    errors.push(source ? `${text} (${source})` : text);
  }
}
