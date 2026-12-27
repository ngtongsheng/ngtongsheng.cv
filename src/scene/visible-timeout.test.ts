import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { visibleTimeout } from "./visible-timeout";

function fakePage(hidden = false) {
  const page = Object.assign(new EventTarget(), { hidden });
  const show = (visible: boolean) => {
    page.hidden = !visible;
    page.dispatchEvent(new Event("visibilitychange"));
  };
  return { page: page as unknown as Document, show };
}

describe("visibleTimeout", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("calls once after the time", () => {
    const onTimeout = vi.fn();
    visibleTimeout(onTimeout, 1000, fakePage().page);
    vi.advanceTimersByTime(999);
    expect(onTimeout).not.toHaveBeenCalled();
    vi.advanceTimersByTime(5000);
    expect(onTimeout).toHaveBeenCalledTimes(1);
  });

  it("does not count time in a hidden tab", () => {
    const onTimeout = vi.fn();
    const { page, show } = fakePage(true);
    visibleTimeout(onTimeout, 1000, page);
    vi.advanceTimersByTime(5000);
    show(true);
    vi.advanceTimersByTime(600);
    show(false);
    vi.advanceTimersByTime(5000);
    show(true);
    vi.advanceTimersByTime(399);
    expect(onTimeout).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onTimeout).toHaveBeenCalledTimes(1);
  });

  it("stays quiet after cancel", () => {
    const onTimeout = vi.fn();
    const { page, show } = fakePage();
    visibleTimeout(onTimeout, 1000, page)();
    show(false);
    show(true);
    vi.advanceTimersByTime(5000);
    expect(onTimeout).not.toHaveBeenCalled();
  });
});
