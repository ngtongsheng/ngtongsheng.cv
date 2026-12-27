/** Calls `onTimeout` once the page has been visible for `ms` in all; time in a hidden tab does not count. Returns cancel. */
export function visibleTimeout(onTimeout: () => void, ms: number, page: Document): () => void {
  let left = ms;
  let since = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const pause = () => {
    if (timer === undefined) return;
    clearTimeout(timer);
    timer = undefined;
    left -= Date.now() - since;
  };
  const cancel = () => {
    pause();
    page.removeEventListener("visibilitychange", onChange);
  };
  const resume = () => {
    since = Date.now();
    timer = setTimeout(() => {
      cancel();
      onTimeout();
    }, left);
  };
  const onChange = () => {
    if (page.hidden) pause();
    else if (timer === undefined) resume();
  };
  page.addEventListener("visibilitychange", onChange);
  if (!page.hidden) resume();
  return cancel;
}
