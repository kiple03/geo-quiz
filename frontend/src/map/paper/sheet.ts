import { MAP_HEIGHT, MAP_WIDTH } from '../geometry';

import type { MapView } from '../useMapZoom';
import { shortWay } from '../wrap';

/** A zoom in screen px: map units → px as `translate(x, y) scale(k)`. */
export interface PaperView {
  x: number;
  y: number;
  k: number;
}

export interface PaperSize {
  width: number;
  height: number;
}

/** What `useMapZoom` reports, in screen px from the corner of the map's box. */
export function inPixels({ transform: { x, y, k }, extent, pixelsPerUnit: px }: MapView): {
  view: PaperView;
  size: PaperSize;
} {
  const [[left, top], [right, bottom]] = extent;
  return {
    view: { x: (x - left) * px, y: (y - top) * px, k: k * px },
    size: { width: (right - left) * px, height: (bottom - top) * px },
  };
}

/** The piece of the map a drawing covers: more than the view, so the map can be dragged. */
export interface SheetArea {
  /** Its top left corner, in map units. */
  left: number;
  top: number;
  /** Its size in px at zoom `k`. */
  width: number;
  height: number;
  /** Screen px per map unit it is drawn at. */
  k: number;
  /** Canvas px per screen px. */
  density: number;
  /** Only as large as the view, to be there sooner. */
  bare?: boolean;
}

/** The most canvas px of one layer: 32 MB, which phones can spare too. */
const MOST_PIXELS = 8e6;
/** Room drawn around the view, as a share of it, at most and at least. */
const MARGIN = 0.5;
const LEAST_MARGIN = 0.1;
/** Sharper than this can't be seen in soft edges and thin lines. */
const MOST_DENSITY = 2;

/**
 * What to draw for a view: the view with room on each side, as much as `MOST_PIXELS` allows.
 * Zoomed out it is once round the world and the view, so it covers the view wherever the map
 * is dragged to (`placeSheet` moves it on by whole worlds). `bare` is just the view.
 */
export function sheetFor(
  view: PaperView,
  size: PaperSize,
  devicePixels: number,
  bare = false,
  worldWidth = MAP_WIDTH,
): SheetArea {
  const { x, y, k } = view;
  const around = worldWidth * k;
  // A map with edges has land and sea beyond them, so it may be drawn there too.
  const mapHeight = worldWidth === Infinity ? Infinity : MAP_HEIGHT;
  const density = Math.min(MOST_DENSITY, Math.max(1, devicePixels));
  const withMargin = (margin: number) => {
    const sideways = Math.ceil(Math.min(size.width * margin, around / 2));
    // Not beyond the map's north and south, unless the view is.
    const above = Math.ceil(Math.min(size.height * margin, Math.max(0, -y)));
    const below = Math.ceil(
      Math.min(size.height * margin, Math.max(0, y + mapHeight * k - size.height)),
    );
    return {
      left: (-x - sideways) / k,
      top: (-y - above) / k,
      width: Math.ceil(size.width) + 2 * sideways,
      height: Math.ceil(size.height) + above + below,
      k,
      density,
    };
  };
  const pixels = (area: SheetArea) => area.width * area.height * area.density ** 2;
  let area: SheetArea = bare ? { ...withMargin(0), bare } : withMargin(MARGIN);
  for (let margin = MARGIN; pixels(area) > MOST_PIXELS && margin > LEAST_MARGIN;) {
    margin -= 0.1;
    area = withMargin(margin);
  }
  if (pixels(area) <= MOST_PIXELS) return area;
  return { ...area, density: Math.sqrt(MOST_PIXELS / (area.width * area.height)) };
}

/** Where a sheet goes on screen under `view`, on the copy of the map nearest the view. */
export function placeSheet(
  sheet: SheetArea,
  view: PaperView,
  size: PaperSize,
  worldWidth = MAP_WIDTH,
) {
  const scale = view.k / sheet.k;
  const around = worldWidth * view.k;
  const left = view.x + sheet.left * view.k;
  const middle = left + (sheet.width * scale) / 2;
  const away = middle - size.width / 2;
  return {
    x: left - away + shortWay(away, around),
    y: view.y + sheet.top * view.k,
    scale,
  };
}

/** Whether the sheet fills the view: all of it that is map (a hair's breadth doesn't count). */
export function covers(
  sheet: SheetArea,
  view: PaperView,
  size: PaperSize,
  worldWidth = MAP_WIDTH,
): boolean {
  const { x, y, scale } = placeSheet(sheet, view, size, worldWidth);
  return (
    x <= 1 &&
    y <= 1 &&
    x + sheet.width * scale >= size.width - 1 &&
    y + sheet.height * scale >= size.height - 1
  );
}
