import { geoInterpolate } from 'd3-geo';
import type { Centre } from '../../game/start/globeDrawing';

/** What a globe shows: the place it faces, and how much larger than the whole globe. */
export interface GlobeView {
  centre: Centre;
  zoom: number;
}

export const MAX_ZOOM = 12;
/** The globe never tips further than this: its poles stay up and down. */
const MAX_LAT = 80;

/** The Atlantic side, with Africa and Europe in the middle. */
export const WHOLE_GLOBE: GlobeView = { centre: [14, 26], zoom: 1 };

/** How a region looks when it is opened, by `Region.name`. */
const REGION_VIEWS: Readonly<Record<string, GlobeView>> = {
  Africa: { centre: [18, 2], zoom: 1.6 },
  Americas: { centre: [-82, 10], zoom: 1.1 },
  Asia: { centre: [86, 28], zoom: 1.45 },
  Europe: { centre: [14, 52], zoom: 3 },
  Oceania: { centre: [160, -16], zoom: 1.5 },
};

export const regionView = (region: string): GlobeView => REGION_VIEWS[region] ?? WHOLE_GLOBE;

const clamp = (value: number, from: number, to: number) => Math.max(from, Math.min(to, value));
export const clampZoom = (zoom: number) => clamp(zoom, 1, MAX_ZOOM);

/** The view after a drag of `[dx, dy]` px, with a globe radius of `pxPerRadian`. */
export function dragged(view: GlobeView, [dx, dy]: [number, number], pxPerRadian: number) {
  const perPx = 180 / Math.PI / pxPerRadian;
  const [lon, lat] = view.centre;
  // Near a pole a degree of longitude is short; not so short that the globe spins wildly.
  const across = Math.max(0.35, Math.cos((lat * Math.PI) / 180));
  const turned = lon - (dx * perPx) / across;
  return {
    ...view,
    centre: [((turned + 540) % 360) - 180, clamp(lat + dy * perPx, -MAX_LAT, MAX_LAT)] as Centre,
  };
}

/** The views between two, for `t` from 0 to 1. */
export function viewsBetween(from: GlobeView, to: GlobeView): (t: number) => GlobeView {
  const centre = geoInterpolate(from.centre, to.centre);
  return (t) => (t >= 1 ? to : { centre: centre(t), zoom: from.zoom * (to.zoom / from.zoom) ** t });
}

/** How far the land moves on screen from one view to another, px: for hatching to go along. */
export function shift(from: GlobeView, to: GlobeView, pxPerRadian: number): [number, number] {
  const rad = Math.PI / 180;
  const turn = ((to.centre[0] - from.centre[0] + 540) % 360) - 180;
  return [
    -turn * rad * Math.cos(to.centre[1] * rad) * pxPerRadian,
    (to.centre[1] - from.centre[1]) * rad * pxPerRadian,
  ];
}
