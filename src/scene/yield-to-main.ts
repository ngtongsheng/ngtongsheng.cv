interface YieldingScheduler {
  yield(): Promise<void>;
}

function canYield(value: unknown): value is YieldingScheduler {
  return (
    typeof value === "object" &&
    value !== null &&
    "yield" in value &&
    typeof value.yield === "function"
  );
}

/**
 * Hands the main thread back to the browser so input and paint can run between chunks of work,
 * then stops the work if it was aborted meanwhile. `scheduler.yield` resumes ahead of other
 * queued tasks; browsers without it fall back to a macrotask.
 */
export async function yieldToMain(signal?: AbortSignal): Promise<void> {
  const scheduler: unknown = Reflect.get(globalThis, "scheduler");
  if (canYield(scheduler)) await scheduler.yield();
  else await new Promise((resolve) => setTimeout(resolve, 0));
  signal?.throwIfAborted();
}
