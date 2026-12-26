import { expect, test, vi } from "vitest";

test("the scene makes its schemas without evaluating text as code", async () => {
  const evaluate = vi.fn(() => {
    throw new EvalError("refused by the Content-Security-Policy");
  });
  vi.stubGlobal("Function", evaluate);
  await import("./create-scene");
  vi.unstubAllGlobals();
  expect(evaluate).not.toHaveBeenCalled();
});
