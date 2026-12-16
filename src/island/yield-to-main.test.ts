import { describe, expect, it } from "vitest";
import { yieldToMain } from "./yield-to-main";

describe("yieldToMain", () => {
  it("resumes after queued work has had a turn", async () => {
    let ran = false;
    setTimeout(() => {
      ran = true;
    }, 0);
    await yieldToMain();
    expect(ran).toBe(true);
  });

  it("rejects with the reason once the work was aborted meanwhile", async () => {
    const abort = new AbortController();
    const pending = yieldToMain(abort.signal);
    abort.abort(new Error("left the page"));
    await expect(pending).rejects.toThrow("left the page");
  });
});
