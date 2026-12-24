import { afterEach, describe, expect, it, vi } from "vitest";
import Page from "./page";

const open = () => Page({ searchParams: Promise.resolve({}) });

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("/scene-preview", () => {
  it("is not found on the live site", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    await expect(open()).rejects.toMatchObject({
      digest: expect.stringContaining("404"),
    });
  });

  it.each(["preview", "development", ""])(
    "opens when VERCEL_ENV is %j",
    async (env) => {
      vi.stubEnv("VERCEL_ENV", env);
      await expect(open()).resolves.toBeTruthy();
    },
  );
});
