import { useEffect, useMemo, useRef, useState } from 'react';
import type { RoughGenerator } from 'roughjs/bin/generator';
import './Highlighter.css';
import { loadOnce } from './lazy';

/** Rough.js loads on first use, in its own chunk: the game never waits for it. */
const loadGenerator = loadOnce(() =>
  import('roughjs/bin/generator').then((m) => new m.RoughGenerator()),
);

interface Box {
  width: number;
  /** The row's middle and height, from the top of the container. */
  middle: number;
  rowHeight: number;
}

/**
 * A hand-drawn ochre highlighter stroke behind a table row (ADR 0018), for the player's
 * own row. Put it in a positioned box that holds the table, before the table, and give
 * it the row. It inks in from left to right once, when it first appears (at once with
 * animations off), and follows the row's place when the layout changes. Decoration
 * only: the row also says "(you)".
 */
function Highlighter({ row }: { row: HTMLElement }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [generator, setGenerator] = useState<RoughGenerator | null>(null);
  const [box, setBox] = useState<Box | null>(null);

  useEffect(() => {
    let current = true;
    loadGenerator().then(
      (loaded) => {
        if (current) setGenerator(loaded);
      },
      // The chunk didn't load: no stroke (the row still says "(you)"); the next row tries again.
      () => {},
    );
    return () => {
      current = false;
    };
  }, []);

  useEffect(() => {
    const container = svgRef.current?.parentElement;
    if (!container) return;
    const measure = () => {
      const outer = container.getBoundingClientRect();
      const inner = row.getBoundingClientRect();
      // Nothing laid out (jsdom, a hidden tab): draw nothing rather than a stray stroke.
      if (outer.width === 0 || inner.height === 0) return setBox(null);
      setBox((prev) => {
        const next = {
          width: Math.round(outer.width),
          middle: Math.round(inner.top - outer.top + inner.height / 2),
          rowHeight: Math.round(inner.height),
        };
        return prev &&
          prev.width === next.width &&
          prev.middle === next.middle &&
          prev.rowHeight === next.rowHeight
          ? prev
          : next;
      });
    };
    measure();
    if (typeof ResizeObserver !== 'function') return;
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    observer.observe(row);
    return () => observer.disconnect();
  }, [row]);

  const strokes = useMemo(() => {
    if (!generator || !box) return [];
    const { width, middle, rowHeight } = box;
    // The same seed every time: the stroke keeps its shape when the layout changes.
    const drawable = generator.line(-2, middle + 1, width + 2, middle - 2, {
      strokeWidth: rowHeight * 0.74,
      roughness: 1.6,
      bowing: 1.4,
      seed: 4,
    });
    return generator.toPaths(drawable).map(({ d, strokeWidth }) => ({ d, strokeWidth }));
  }, [generator, box]);

  return (
    <svg
      ref={svgRef}
      className="highlighter"
      aria-hidden="true"
      width={box?.width ?? 0}
      height="100%"
    >
      {strokes.map(({ d, strokeWidth }, i) => (
        // pathLength 1: the ink-in animation needs no measuring.
        <path key={i} d={d} strokeWidth={strokeWidth} pathLength={1} />
      ))}
    </svg>
  );
}

export default Highlighter;
