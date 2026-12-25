import { useEffect, useMemo, useRef, useState } from 'react';
import type { RoughGenerator } from 'roughjs/bin/generator';
import './Ink.css';
import { useRoughGenerator } from './useRoughGenerator';

interface InkProps {
  /**
   * `row`: a broad highlighter behind a line of a list. `word`: a short one behind a name or
   * a place. `box`: a drawn frame, filled. `dashed`: a dashed one, empty.
   */
  kind: 'row' | 'word' | 'box' | 'dashed';
  /** Keeps its shape the same on every visit. */
  seed: number;
}

interface Stroke {
  d: string;
  className: string;
  width: number;
}

function boxStrokes(
  generator: RoughGenerator,
  width: number,
  height: number,
  seed: number,
  filled: boolean,
): Stroke[] {
  const drawable = generator.rectangle(0.5, 0.5, width - 1, height - 1, {
    seed,
    roughness: 1,
    bowing: 1.3,
    strokeWidth: 1.5,
    stroke: 'line',
    ...(filled && { fill: 'fill', fillStyle: 'solid' }),
  });
  return generator.toPaths(drawable).map(({ d, fill, strokeWidth }) => ({
    d,
    className: fill === 'fill' ? 'ink-fill' : 'ink-line',
    width: strokeWidth,
  }));
}

/** A few quick strokes of a flat pen, one under the other: uneven ends and edges. */
function penStrokes(
  generator: RoughGenerator,
  width: number,
  height: number,
  seed: number,
  row: boolean,
): Stroke[] {
  const noise = (k: number) => {
    const v = Math.sin(seed * 12.9 + k * 78.2) * 43758.5;
    return v - Math.floor(v);
  };
  const [uneven, reach] = row ? [12, 9] : [5, 1];
  const heights = row ? [0.25, 0.5, 0.75] : [0.34, 0.55, 0.76];
  return heights.flatMap((part, k) => {
    const y = height * part;
    const from = noise(k) * uneven - reach;
    const to = width - noise(k + 9) * uneven + reach;
    const drawable = generator.line(from, y + height * 0.05, to, y - height * 0.05, {
      seed: seed + k,
      strokeWidth: height * (row ? 0.31 : 0.3),
      roughness: row ? 1.3 : 0.9,
      bowing: row ? 1 : 1.5,
      disableMultiStroke: true,
    });
    return generator
      .toPaths(drawable)
      .map(({ d, strokeWidth }) => ({ d, className: 'ink-stroke', width: strokeWidth }));
  });
}

/**
 * Something drawn by hand behind its parent's text (ADR 0063): a highlighter's stroke, or a
 * box. Follows the parent's size. Colours come from the parent (`--ink-mark`, `--ink-fill`,
 * `--ink-line`). Decoration only: hidden from screen readers, so what it says must also be said
 * in words. The parent gets the class `ink-holder` from its own markup, and `ink-drawn` once
 * this draws.
 */
function Ink({ kind, seed }: InkProps) {
  const ref = useRef<SVGSVGElement>(null);
  const generator = useRoughGenerator();
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);

  useEffect(() => {
    const parent = ref.current?.parentElement;
    if (!parent) return;
    const measure = () => {
      const { offsetWidth: width, offsetHeight: height } = parent;
      setSize((old) =>
        old?.width === width && old.height === height
          ? old
          : width && height
            ? { width, height }
            : null,
      );
    };
    measure();
    if (typeof ResizeObserver !== 'function') return;
    const observer = new ResizeObserver(measure);
    observer.observe(parent);
    return () => observer.disconnect();
  }, []);

  const strokes = useMemo(() => {
    if (!generator || !size) return null;
    const { width, height } = size;
    return kind === 'box' || kind === 'dashed'
      ? boxStrokes(generator, width, height, seed, kind === 'box')
      : penStrokes(generator, width, height, seed, kind === 'row');
  }, [generator, size, kind, seed]);

  const drawn = strokes !== null;
  useEffect(() => {
    const parent = ref.current?.parentElement;
    parent?.classList.toggle('ink-drawn', drawn);
    return () => parent?.classList.remove('ink-drawn');
  }, [drawn]);

  const look = kind === 'row' || kind === 'word' ? 'ink-mark' : `ink-${kind}`;
  return (
    <svg
      ref={ref}
      // Drawn (so also drawn in) only once there is something to draw.
      className={drawn ? `ink ${look}` : 'ink'}
      aria-hidden="true"
      focusable="false"
      width={size?.width ?? 0}
      height={size?.height ?? 0}
    >
      {strokes?.map(({ d, className, width }, i) => (
        <path key={i} d={d} className={className} strokeWidth={width} />
      ))}
    </svg>
  );
}

export default Ink;
