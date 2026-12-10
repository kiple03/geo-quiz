import { useLayoutEffect, useState, type RefObject } from 'react';

/** A box's size in whole px. */
export interface BoxSize {
  width: number;
  height: number;
}

/**
 * The size of `ref`'s element, measured before paint and again when it changes, in
 * whole px (so a sub-pixel change doesn't redraw). The same object until the size
 * really changes, so it can be compared by identity. Null until measured, and in jsdom
 * (no layout) 0 × 0.
 */
export function useBoxSize(ref: RefObject<HTMLElement | null>): BoxSize | null {
  const [size, setSize] = useState<BoxSize | null>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => {
      const { width, height } = element.getBoundingClientRect();
      const next = { width: Math.round(width), height: Math.round(height) };
      setSize((old) =>
        old && old.width === next.width && old.height === next.height ? old : next,
      );
    };
    measure();
    // jsdom has no ResizeObserver.
    if (typeof ResizeObserver !== 'function') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}
