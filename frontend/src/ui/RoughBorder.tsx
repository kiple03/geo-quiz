import { useEffect, useMemo, useRef, useState } from 'react';
import type { RoughGenerator } from 'roughjs/bin/generator';
import { loadRoughGenerator } from './loadRough';
import './RoughBorder.css';

/** How far the drawing reaches past the box, so the wobbly line isn't clipped. */
const PAD = 6;

interface Size {
  width: number;
  height: number;
}

/**
 * A hand-drawn dash-dot border with faint hatching, round its positioned parent: the home
 * tiles, countries drawn by hand on the atlas sheet (ADR 0018, Screens). `seed` keeps its
 * shape the same on every visit. Until Rough.js has loaded (or if it can't), the parent
 * keeps its own CSS border: the parent gets `rough-border-drawn` only once this draws.
 * Decoration: hidden from screen readers.
 */
function RoughBorder({ seed }: { seed: number }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [generator, setGenerator] = useState<RoughGenerator | null>(null);
  const [size, setSize] = useState<Size | null>(null);

  useEffect(() => {
    let current = true;
    loadRoughGenerator().then(
      (loaded) => {
        if (current) setGenerator(loaded);
      },
      () => {},
    );
    return () => {
      current = false;
    };
  }, []);

  useEffect(() => {
    const parent = svgRef.current?.parentElement;
    if (!parent) return;
    const measure = () => {
      const width = Math.round(parent.offsetWidth);
      const height = Math.round(parent.offsetHeight);
      setSize((prev) =>
        prev?.width === width && prev.height === height
          ? prev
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

  const drawing = useMemo(() => {
    if (!generator || !size) return null;
    const { width, height } = size;
    const hatch = generator.rectangle(PAD, PAD, width, height, {
      stroke: 'none',
      fill: 'currentColor',
      fillStyle: 'hachure',
      hachureAngle: -41,
      hachureGap: 8,
      fillWeight: 0.6,
      roughness: 1.2,
      seed: 30 + seed,
    });
    const border = generator.rectangle(PAD, PAD, width, height, {
      strokeWidth: 1.6,
      roughness: 0.9,
      bowing: 1.2,
      seed: 50 + seed,
    });
    return {
      hatch: generator.toPaths(hatch).map((p) => p.d),
      border: generator.toPaths(border).map((p) => p.d),
    };
  }, [generator, size, seed]);

  useEffect(() => {
    const parent = svgRef.current?.parentElement;
    parent?.classList.toggle('rough-border-drawn', drawing !== null);
    return () => parent?.classList.remove('rough-border-drawn');
  }, [drawing]);

  return (
    <svg
      ref={svgRef}
      className="rough-border"
      aria-hidden="true"
      focusable="false"
      viewBox={size ? `0 0 ${size.width + PAD * 2} ${size.height + PAD * 2}` : undefined}
    >
      {drawing?.hatch.map((d, i) => (
        <path key={`h${i}`} className="rough-border-hatch" d={d} />
      ))}
      {drawing?.border.map((d, i) => (
        <path key={`b${i}`} className="rough-border-line" d={d} />
      ))}
    </svg>
  );
}

export default RoughBorder;
