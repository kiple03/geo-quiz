import type { BoxSize } from '../../ui/useBoxSize';
import {
  MAP_HEIGHT,
  MAP_WIDTH,
  projectBox,
  WORLD_VIEW,
  type GeoBox,
  type MapBounds,
} from '../../map/geometry';

/** A zoom of the inset map: map units → px as `translate(x, y) scale(k)`. */
export interface InsetView {
  x: number;
  y: number;
  k: number;
}

/** The size the inset is drawn at, px. */
export type InsetSize = BoxSize;

/**
 * The area a round covers, in map units: its regions' frame (`regionsFrame`), or the world's
 * land. What the inset map and the results map show at rest.
 */
export const regionArea = (frame: GeoBox | undefined): MapBounds =>
  frame ? projectBox(frame) : WORLD_VIEW;

/** How much of the inset an answered country's largest part fills, at most. */
const TARGET_SHARE = 0.45;
/**
 * The least the inset shows across once zoomed in, in map units (the world is 1000
 * wide, so about 9° of longitude): a tiny country is shown with its neighbours, not
 * blown up to fill the inset.
 */
const MIN_SPAN = 25;

/**
 * The region at rest: `area` (map units) fitted into the inset, centred. As on the map game's
 * map (ADR 0043), never more than one world across, and nothing beyond the map's north and
 * south while there is map to show.
 */
export function restView({ width, height }: InsetSize, area: MapBounds): InsetView {
  const [[x0, y0], [x1, y1]] = area;
  const k = Math.max(width / MAP_WIDTH, Math.min(width / (x1 - x0), height / (y1 - y0)));
  const y = (height - k * (y0 + y1)) / 2;
  const least = height - k * MAP_HEIGHT;
  return {
    x: (width - k * (x0 + x1)) / 2,
    y: least < 0 ? Math.max(least, Math.min(0, y)) : least / 2,
    k,
  };
}

/** All of `area` in the box, centred: the rest view of a map with edges (ADR 0069). */
export function wholeView({ width, height }: InsetSize, area: MapBounds): InsetView {
  const [[x0, y0], [x1, y1]] = area;
  const k = Math.min(width / (x1 - x0), height / (y1 - y0));
  return { x: (width - k * (x0 + x1)) / 2, y: (height - k * (y0 + y1)) / 2, k };
}

/**
 * Zoomed to an answered country: `target` is the bounds of its largest part (MapShape
 * `labelBounds`), never the box round all its parts, which for France would be in the
 * Atlantic (ADR 0018, Inset map). Never zooms out past the rest view.
 */
export function targetView(size: InsetSize, area: MapBounds, target: MapBounds): InsetView {
  const rest = restView(size, area);
  const [[x0, y0], [x1, y1]] = target;
  const fit = TARGET_SHARE * Math.min(size.width / (x1 - x0 || 1), size.height / (y1 - y0 || 1));
  const most = size.width / MIN_SPAN;
  const k = Math.max(rest.k, Math.min(fit, most));
  return {
    x: size.width / 2 - (k * (x0 + x1)) / 2,
    y: size.height / 2 - (k * (y0 + y1)) / 2,
    k,
  };
}

/** A map point in px under `view`. */
export function toInset(view: InsetView, [x, y]: [number, number]): [number, number] {
  return [view.x + view.k * x, view.y + view.k * y];
}
