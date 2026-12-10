import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { motionEnabled } from '../settings/motion';
import './ContourPaper.css';
import {
  CELL,
  SEA_LEVEL,
  THRESHOLDS,
  TILE,
  contourPath,
  gridLabels,
  hashSeed,
  spotHeights,
  terrainField,
  type ContourLine,
  type GridLabels,
  type Lane,
  type SpotHeight,
} from './contourTerrain';
import { loadContours, type Contours } from './loadContours';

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

/** How long the draw-in runs (CSS: 1.2 s, the last level starting 0.7 s late). */
const DRAW_IN_MS = 2000;

/** One TILE-tall strip of contour lines, `top` pixels down the paper. */
interface Tile {
  top: number;
  lines: ContourLine[];
  /** The ground below SEA_LEVEL, with water on; else null. */
  water: string | null;
}

function buildTile(
  contours: Contours,
  seed: number,
  width: number,
  top: number,
  water: boolean,
): Tile {
  const field = terrainField(seed, width, top, TILE);
  const values = Array.from(field.values);
  const lines = contours()
    .size([field.columns, field.rows])
    .thresholds(water ? THRESHOLDS.filter((level) => level > SEA_LEVEL) : [...THRESHOLDS])(values)
    .map((c) => contourPath(c.coordinates));
  // d3-contour finds ground above a level: below the sea level is above it, upside down.
  const sea = water
    ? contours().size([field.columns, field.rows]).thresholds([-SEA_LEVEL])(
        values.map((value) => -value),
      )[0]
    : undefined;
  return { top, lines, water: sea ? contourPath(sea.coordinates).d || null : null };
}

interface Paper {
  /** The terrain it shows (its name, and whether it has water). */
  name: string;
  width: number;
  /** Whole tiles: at least as tall as the box (the rest is clipped). */
  height: number;
  tiles: Tile[];
  spots: SpotHeight[];
  grid: GridLabels;
  /** Draw the lines in: only the first time a page shows, with animations on. */
  drawIn: boolean;
}

/**
 * Contour paper (ADR 0018): contour lines, spot heights and a lettered grid in the
 * margin, from seeded noise, behind a page's content. `name` picks the terrain (the
 * page's path), so every page has hills of its own. Put it first in a positioned box,
 * right before the content; it fills the box. The lines come in TILE-tall strips, each
 * its own SVG, so the browser paints only the ones in view (also while they draw in),
 * and a page that grows only gets new strips; a new width builds them all again. Spot
 * heights and row numbers go only in the margins beside the content (none where there
 * are none, e.g. on a phone). With `water` (the home page, an atlas sheet), the lowest
 * ground is sea and lakes with a coastline, and the lines are stronger (elsewhere they
 * stay faint behind the text). Decoration only: hidden from screen readers.
 */
function ContourPaper({ name, water = false }: { name: string; water?: boolean }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [paper, setPaper] = useState<Paper | null>(null);
  // The terrain last built and when it began drawing in: a new build while it still
  // draws in (e.g. the page grew as its data came) keeps drawing in; a later one (a
  // resize) doesn't start again.
  const builtRef = useRef<{ name: string; drawInFrom: number | null } | null>(null);

  // One key for the terrain: the same name with and without water are different papers.
  const terrain = water ? `${name} water` : name;
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    let current = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // The strips built (or being built) and the width they were built for.
    let built: { width: number; tiles: Tile[] } = { width: 0, tiles: [] };
    let pending = 0;

    const build = async () => {
      const width = Math.round(box.clientWidth);
      // Nothing laid out (jsdom, a hidden tab): nothing to draw.
      if (width === 0 || box.clientHeight === 0) return;
      const count = Math.ceil(box.clientHeight / TILE);
      if (width === built.width && count <= built.tiles.length + pending) return;
      const keep = width === built.width ? built.tiles : [];
      if (width !== built.width) built = { width, tiles: [] };
      pending = count - keep.length;
      let contours: Contours;
      try {
        contours = await loadContours();
      } catch {
        // The chunk didn't load: no paper for now; the next size change tries again.
        if (current) {
          built = { width: 0, tiles: [] };
          pending = 0;
        }
        return;
      }
      // Gone, or a newer build (a new width) took over.
      if (!current || built.width !== width) return;
      const seed = hashSeed(name);
      const tiles = [...built.tiles];
      for (let i = tiles.length; i < count; i++)
        tiles.push(buildTile(contours, seed, width, i * TILE, water));
      built = { width, tiles };
      pending = 0;
      const height = tiles.length * TILE;
      const lanes = margins(box, width);
      const spots = spotHeights(seed, height, lanes);
      const grid = gridLabels(width, height);
      // Row numbers only where the left margin has room (not on a phone's 16px).
      if (lanes[0].to - lanes[0].from < ROW_NUMBER_ROOM) grid.rows = [];
      const now = performance.now();
      const last = builtRef.current;
      let drawInFrom: number | null;
      if (last?.name !== terrain) drawInFrom = motionEnabled() ? now : null;
      else
        drawInFrom =
          last.drawInFrom !== null && now - last.drawInFrom < DRAW_IN_MS ? last.drawInFrom : null;
      builtRef.current = { name: terrain, drawInFrom };
      setPaper({ name: terrain, width, height, tiles, spots, grid, drawIn: drawInFrom !== null });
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
  }, [name, water, terrain]);

  // Another page's paper never shows while this one's is built.
  const shown = paper?.name === terrain ? paper : null;
  return (
    <div
      ref={boxRef}
      className={`contour-paper${water ? ' contour-paper--sheet' : ''}${shown?.drawIn ? ' contour-paper-draw' : ''}`}
      aria-hidden="true"
    >
      {shown && (
        <>
          {shown.tiles.map(({ top, lines, water: sea }) => (
            <svg
              key={`${shown.name} ${shown.width} ${top}`}
              className="contour-tile"
              width={shown.width}
              height={TILE}
              style={{ top }}
            >
              {sea && <path className="contour-water" d={sea} />}
              {lines.map(({ d, longest }, i) => (
                <path
                  key={i}
                  d={d}
                  className={i % 4 === 0 ? 'contour-index' : undefined}
                  // The dash starts again on every ring of the path, so each ring draws
                  // in at the same pace, the longest one last.
                  style={
                    { '--contour-length': longest, animationDelay: `${i * 0.05}s` } as CSSProperties
                  }
                />
              ))}
            </svg>
          ))}
          <svg className="contour-marks" width={shown.width} height={shown.height}>
            {shown.spots.map(({ x, y, metres }) => (
              <g key={`${x} ${y}`} className="contour-spot">
                <path d={`M${x} ${y - 4}l3.5 6h-7z`} />
                <text x={x + 6} y={y + 2}>
                  {metres}
                </text>
              </g>
            ))}
            {shown.grid.columns.map(({ label, x }) => (
              <text key={label} className="contour-grid" x={x} y={CELL + 6} textAnchor="middle">
                {label}
              </text>
            ))}
            {shown.grid.rows.map(({ label, y }) => (
              <text key={label} className="contour-grid" x={6} y={y}>
                {label}
              </text>
            ))}
          </svg>
        </>
      )}
    </div>
  );
}

export default ContourPaper;
