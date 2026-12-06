import { useEffect, useRef, useState } from 'react';
import { motionEnabled } from '../settings/motion';
import './ContourPaper.css';
import {
  CELL,
  THRESHOLDS,
  contourPath,
  gridLabels,
  hashSeed,
  spotHeights,
  terrainField,
  type GridLabels,
  type Lane,
  type SpotHeight,
} from './contourTerrain';

/** d3-contour loads on first use, in its own chunk: the game never waits for it. */
let contoursPromise: Promise<typeof import('d3-contour').contours> | null = null;
function loadContours() {
  contoursPromise ??= import('d3-contour').then((m) => m.contours);
  return contoursPromise;
}

/**
 * The strips left and right of the content beside the paper (its next sibling's
 * content box), where spot heights can't write over text.
 */
function margins(box: HTMLElement, width: number): Lane[] {
  const content = box.nextElementSibling;
  if (!(content instanceof HTMLElement)) return [{ from: 0, to: width }];
  const outer = box.getBoundingClientRect();
  const inner = content.getBoundingClientRect();
  const style = getComputedStyle(content);
  const left = inner.left - outer.left + parseFloat(style.paddingLeft || '0');
  const right = inner.right - outer.left - parseFloat(style.paddingRight || '0');
  return [
    { from: 0, to: Math.round(left) },
    { from: Math.round(right), to: width },
  ];
}

/** The left margin needs this much room for the grid's row numbers. */
const ROW_NUMBER_ROOM = 24;

/** Wait this long after the last size change before building again. */
const RESIZE_DELAY = 150;

interface Paper {
  /** The terrain it shows. */
  name: string;
  width: number;
  height: number;
  lines: string[];
  spots: SpotHeight[];
  grid: GridLabels;
  /** Draw the lines in: only the first time a page shows, with animations on. */
  drawIn: boolean;
}

/**
 * Contour paper (ADR 0018): contour lines, spot heights and a lettered grid in the
 * margin, from seeded noise, behind a page's content. `name` picks the terrain (the
 * page's path), so every page has hills of its own. Put it first in a positioned box,
 * right before the content; it fills the box and is built again only when the box's
 * size changes. Spot heights and row numbers go only in the margins beside the
 * content (none where there are none, e.g. on a phone). Decoration only: hidden from screen readers.
 */
function ContourPaper({ name }: { name: string }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [paper, setPaper] = useState<Paper | null>(null);
  // The terrain last built, so a resize redraws it without drawing it in again.
  const builtRef = useRef<string | null>(null);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    let current = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let size = '';

    const build = async () => {
      const width = Math.round(box.clientWidth);
      const height = Math.round(box.clientHeight);
      // Nothing laid out (jsdom, a hidden tab): nothing to draw.
      if (width === 0 || height === 0) return;
      if (`${width}x${height}` === size) return;
      size = `${width}x${height}`;
      const contours = await loadContours();
      if (!current) return;
      const seed = hashSeed(name);
      const field = terrainField(seed, width, height);
      const lines = contours()
        .size([field.columns, field.rows])
        .thresholds([...THRESHOLDS])(Array.from(field.values))
        .map((c) => contourPath(c.coordinates));
      const lanes = margins(box, width);
      const spots = spotHeights(seed, height, lanes);
      const grid = gridLabels(width, height);
      // Row numbers only where the left margin has room (not on a phone's 16px).
      if (lanes[0].to - lanes[0].from < ROW_NUMBER_ROOM) grid.rows = [];
      const drawIn = motionEnabled() && builtRef.current !== name;
      builtRef.current = name;
      setPaper({
        name,
        width,
        height,
        lines,
        spots,
        grid,
        drawIn,
      });
    };

    void build();
    if (typeof ResizeObserver !== 'function') return;
    const observer = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => void build(), RESIZE_DELAY);
    });
    observer.observe(box);
    return () => {
      current = false;
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [name]);

  return (
    <div ref={boxRef} className="contour-paper" aria-hidden="true">
      {/* Another page's paper never shows while this one's is built. */}
      {paper?.name === name && (
        <svg
          key={name}
          className={paper.drawIn ? 'contour-paper-draw' : undefined}
          width={paper.width}
          height={paper.height}
        >
          {paper.lines.map((d, i) => (
            <path
              key={i}
              d={d}
              className={i % 4 === 0 ? 'contour-index' : undefined}
              pathLength={1}
              style={{ animationDelay: `${i * 0.05}s` }}
            />
          ))}
          {paper.spots.map(({ x, y, metres }) => (
            <g key={`${x} ${y}`} className="contour-spot">
              <path d={`M${x} ${y - 4}l3.5 6h-7z`} />
              <text x={x + 6} y={y + 2}>
                {metres}
              </text>
            </g>
          ))}
          {paper.grid.columns.map(({ label, x }) => (
            <text key={label} className="contour-grid" x={x} y={CELL + 6} textAnchor="middle">
              {label}
            </text>
          ))}
          {paper.grid.rows.map(({ label, y }) => (
            <text key={label} className="contour-grid" x={6} y={y}>
              {label}
            </text>
          ))}
        </svg>
      )}
    </div>
  );
}

export default ContourPaper;
