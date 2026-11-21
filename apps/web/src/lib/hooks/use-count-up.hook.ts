'use client';

import * as React from 'react';

const easeOutExpo = (t: number) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t));

/**
 * Counts from 0 up to `target` once `start` becomes true.
 *
 * The first render always returns `target`, so server HTML (and no-JS visitors) get the real
 * number and hydration matches. Animation only runs in the browser when `animate` is true and
 * `requestAnimationFrame` exists; otherwise the value stays at `target`.
 */
export function useCountUp(
  target: number | undefined,
  { start, animate, durationMs = 1600 }: { start: boolean; animate: boolean; durationMs?: number },
): number | undefined {
  const [value, setValue] = React.useState<number | undefined>(target);
  const finished = React.useRef(false);

  React.useEffect(() => {
    const canAnimate =
      animate && !finished.current && typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function';

    if (target === undefined || !canAnimate) {
      setValue(target);
      return;
    }
    if (!start) {
      // Still below the fold: park at 0 so the count-up is seen when it scrolls in
      setValue(0);
      return;
    }

    let frame = 0;
    const startedAt = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / durationMs);
      setValue(target * easeOutExpo(progress));
      if (progress < 1) {
        frame = window.requestAnimationFrame(tick);
      } else {
        finished.current = true;
      }
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [target, start, animate, durationMs]);

  return value;
}
