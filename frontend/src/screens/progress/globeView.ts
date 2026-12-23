import { geoInterpolate } from 'd3-geo';
import type { Position } from 'geojson';
import type { Centre } from '../../game/start/globeDrawing';

/** What a globe shows: the place it faces, and how much larger that is than on the whole globe. */
export interface GlobeView {
  centre: Centre;
  zoom: number;
}

export const MAX_ZOOM = 9;
/** The globe never tips further than this: its poles stay up and down. */
const MAX_LAT = 80;
const RAD = Math.PI / 180;

/** The Atlantic side, with Africa and Europe in the middle. */
export const WHOLE_GLOBE: GlobeView = { centre: [14, 26], zoom: 1 };

/** How a region looks when it is opened, by `Region.name`. */
const REGION_VIEWS: Readonly<Record<string, GlobeView>> = {
  Africa: { centre: [18, 2], zoom: 1.5 },
  Americas: { centre: [-82, 10], zoom: 1.05 },
  Asia: { centre: [86, 28], zoom: 1.4 },
  Europe: { centre: [14, 52], zoom: 2.7 },
  Oceania: { centre: [150, -18], zoom: 1.4 },
};

export const regionView = (region: string): GlobeView => REGION_VIEWS[region] ?? WHOLE_GLOBE;

export const clamp = (value: number, from: number, to: number) =>
  Math.max(from, Math.min(to, value));
export const clampZoom = (zoom: number) => clamp(zoom, 1, MAX_ZOOM);
/** From 0 at `from` to 1 at `to`, without corners. */
export const smooth = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};
const roundTheWorld = (lon: number) => ((((lon + 180) % 360) + 360) % 360) - 180;

/** The view after a drag of `[dx, dy]` px, with a globe radius of `pxPerRadian`. */
export function dragged(
  view: GlobeView,
  [dx, dy]: readonly [number, number],
  pxPerRadian: number,
): GlobeView {
  const perPx = 1 / RAD / pxPerRadian;
  const [lon, lat] = view.centre;
  // Near a pole a degree of longitude is short; not so short that the globe spins wildly.
  const across = Math.max(0.35, Math.cos(lat * RAD));
  return {
    ...view,
    centre: [
      roundTheWorld(lon - (dx * perPx) / across),
      clamp(lat + dy * perPx, -MAX_LAT, MAX_LAT),
    ],
  };
}

/** The views between two, for `t` from 0 to 1. */
export function viewsBetween(from: GlobeView, to: GlobeView): (t: number) => GlobeView {
  const centre = geoInterpolate(from.centre, to.centre);
  return (t) => (t >= 1 ? to : { centre: centre(t), zoom: from.zoom * (to.zoom / from.zoom) ** t });
}

/** How far the land moves on screen from one view to another, px: for hatching to go along. */
export function shift(from: GlobeView, to: GlobeView, pxPerRadian: number): [number, number] {
  const turn = roundTheWorld(to.centre[0] - from.centre[0]);
  return [
    -turn * RAD * Math.cos(to.centre[1] * RAD) * pxPerRadian,
    (to.centre[1] - from.centre[1]) * RAD * pxPerRadian,
  ];
}

export type Vector = readonly [number, number, number];

export const onSphere = ([lon, lat]: Position): Vector => [
  Math.cos(lat * RAD) * Math.cos(lon * RAD),
  Math.cos(lat * RAD) * Math.sin(lon * RAD),
  Math.sin(lat * RAD),
];

/** The globe's size: its box in px, and its radius, which stays the same at every zoom. */
export interface GlobeSize {
  width: number;
  height: number;
  radius: number;
}

/** The globe's radius, as a share of the smaller side of its box; the rest is for its ticks. */
export const GLOBE_SHARE = 0.465;

export const globeSize = (width: number, height: number): GlobeSize => ({
  width,
  height,
  radius: Math.min(width, height) * GLOBE_SHARE,
});

/**
 * Where places are on screen. A closer look doesn't enlarge the globe but stretches the angles
 * from its middle by the zoom (ADR 0059), so its edge is always a horizon.
 */
export interface GlobeProjection extends GlobeSize {
  zoom: number;
  /** East, north and towards the viewer, as directions on the sphere. */
  axes: readonly [Vector, Vector, Vector];
  /** Px per radian in the middle. */
  pxPerRadian: number;
}

export function projectionOf({ centre, zoom }: GlobeView, size: GlobeSize): GlobeProjection {
  const front = onSphere(centre);
  const lon = centre[0] * RAD;
  const east: Vector = [-Math.sin(lon), Math.cos(lon), 0];
  const north: Vector = [
    front[1] * east[2] - front[2] * east[1],
    front[2] * east[0] - front[0] * east[2],
    front[0] * east[1] - front[1] * east[0],
  ];
  return { ...size, zoom, axes: [east, north, front], pxPerRadian: size.radius * zoom };
}

const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** A place in px, and `depth` towards the viewer in radii: below 0 it is out of sight. */
export function project(at: Vector, { axes, zoom, width, height, radius }: GlobeProjection) {
  let [x, y, depth] = [dot(axes[0], at), dot(axes[1], at), dot(axes[2], at)];
  if (zoom !== 1) {
    const away = Math.hypot(x, y);
    const angle = Math.atan2(away, depth) * zoom;
    const by = angle < Math.PI / 2 && away > 1e-9 ? Math.sin(angle) / away : 0;
    [x, y, depth] = [x * by, y * by, angle < Math.PI / 2 ? Math.cos(angle) : -1];
  }
  return { x: width / 2 + x * radius, y: height / 2 - y * radius, depth };
}

/** The place at `[x, y]` px; null beside the globe. */
export function placeAt(
  [x, y]: readonly [number, number],
  { axes, zoom, width, height, radius }: GlobeProjection,
): Centre | null {
  const [right, up] = [(x - width / 2) / radius, (height / 2 - y) / radius];
  const away = Math.hypot(right, up);
  if (away > 1) return null;
  const angle = Math.asin(away) / zoom;
  const by = away > 1e-9 ? Math.sin(angle) / away : 0;
  const [e, n, f] = [right * by, up * by, Math.cos(angle)];
  const on = (i: 0 | 1 | 2) => axes[0][i] * e + axes[1][i] * n + axes[2][i] * f;
  return [Math.atan2(on(1), on(0)) / RAD, Math.asin(clamp(on(2), -1, 1)) / RAD];
}
