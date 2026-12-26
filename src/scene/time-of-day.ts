/** Which of the four looks the visitor's local hour belongs to, fixed when the page loads. */

export type Phase = "dawn" | "day" | "dusk" | "night";

/** The hour each phase takes over, in clock order; night runs on past midnight. */
const PHASE_STARTS: readonly (readonly [number, Phase])[] = [
  [5.25, "dawn"],
  [8.25, "day"],
  [17, "dusk"],
  [20.5, "night"],
];

/** The phase name for `data-phase` and for the scene's look. */
export function phaseFor(hour: number): Phase {
  const clock = ((hour % 24) + 24) % 24;
  return PHASE_STARTS.findLast(([start]) => clock >= start)?.[1] ?? "night";
}

/**
 * Source of the inline script that runs before first paint. It stamps `data-phase` (for the CSS
 * backdrop) and `data-hour` (read by the scene, so both agree) on <html>. It mirrors `phaseFor`
 * on the same table. With `hourOverride`, `?hour=NN` replaces the clock so each look can be checked.
 */
export function phaseScript(hourOverride: boolean): string {
  const override = hourOverride
    ? `var q=new URLSearchParams(location.search).get("hour");if(q!==null&&/^[0-9]{1,2}([.][0-9]+)?$/.test(q)&&+q<24)h=+q;`
    : "";
  return `(function(){var d=new Date(),h=d.getHours()+d.getMinutes()/60;${override}var s=${JSON.stringify(PHASE_STARTS)},p=s[s.length-1][1];for(var i=0;i<s.length;i++)if(h>=s[i][0])p=s[i][1];var e=document.documentElement;e.dataset.phase=p;e.dataset.hour=String(h);})();`;
}
