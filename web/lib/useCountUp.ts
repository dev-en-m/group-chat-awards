"use client";

import { useEffect, useState } from "react";

// useCountUp moves a number from 0 to `target` in `ms` milliseconds, fast at first, then slower.
// With "reduce motion" on, it shows the final number at once.
export function useCountUp(target: number, ms: number, start: boolean): number {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (!start) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      requestAnimationFrame(() => setValue(target));
      return;
    }
    const began = performance.now();
    let id = requestAnimationFrame(function tick(now) {
      const p = Math.min(1, (now - began) / ms);
      setValue(Math.round(target * (1 - Math.pow(1 - p, 2))));
      if (p < 1) id = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(id);
  }, [target, ms, start]);
  return value;
}