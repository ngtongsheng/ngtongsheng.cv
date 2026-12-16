import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    // PGlite boots a Postgres in WASM per test file; the default 10 s hook limit fails on a loaded CI runner or laptop.
    hookTimeout: 60_000,
    testTimeout: 60_000,
    // server-only throws outside React's server runtime; tests run server modules directly.
    alias: {
      "server-only": new URL(
        "./node_modules/server-only/empty.js",
        import.meta.url,
      ).pathname,
    },
  },
});
