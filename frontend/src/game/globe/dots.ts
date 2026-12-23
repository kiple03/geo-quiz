import type { Centre } from '../start/globeDrawing';

/** A small country on a globe (ADR 0037): a dot where its largest part is. */
export interface GlobeDot {
  id: string;
  /** `[longitude, latitude]`. */
  at: Centre;
  /** How wide its largest part is, in radians on the globe. */
  breadth: number;
}

/** A dot goes as its country gets this wide, px: then it can be seen and tapped by itself. */
const DOT_GOES = [10, 16] as const;
/** How far from a dot a tap or click still means it, px. */
export const DOT_REACH = { touch: 20, mouse: 9 } as const;

const share = (value: number, from: number, to: number) =>
  Math.max(0, Math.min(1, (value - from) / (to - from)));

/**
 * Where a place is on the globe facing `centre`, in radii from its middle: x to the right, y
 * down, and `depth` towards the viewer (behind the globe below 0).
 */
export function onGlobe([lon, lat]: Centre, centre: Centre) {
  const rad = Math.PI / 180;
  const [turn, p, p0] = [(lon - centre[0]) * rad, lat * rad, centre[1] * rad];
  return {
    x: Math.cos(p) * Math.sin(turn),
    y: -(Math.cos(p0) * Math.sin(p) - Math.sin(p0) * Math.cos(p) * Math.cos(turn)),
    depth: Math.sin(p0) * Math.sin(p) + Math.cos(p0) * Math.cos(p) * Math.cos(turn),
  };
}

/**
 * A dot's size (px) and how clearly it shows. All of it changes smoothly, with no thresholds:
 * on a globe that turns or grows, a dot that pops up or away is what the eye goes to.
 */
export function dotLook(dot: GlobeDot, depth: number, pxPerRadian: number, zoom: number) {
  const grown = share(dot.breadth * pxPerRadian, ...DOT_GOES);
  return {
    radius: 3.6 + 2.4 * share(zoom, 1, 2.2),
    opacity: share(depth, 0.02, 0.2) * (1 - grown),
  };
}

/** The dot a tap at `[x, y]` (px from the globe's middle) means, if it is near one. */
export function dotAt<T extends GlobeDot>(
  dots: readonly T[],
  [x, y]: [number, number],
  { centre, pxPerRadian, zoom }: { centre: Centre; pxPerRadian: number; zoom: number },
  reach: number,
): T | undefined {
  let nearest: T | undefined;
  let least = reach;
  for (const dot of dots) {
    const place = onGlobe(dot.at, centre);
    if (dotLook(dot, place.depth, pxPerRadian, zoom).opacity < 0.3) continue;
    const away = Math.hypot(place.x * pxPerRadian - x, place.y * pxPerRadian - y);
    if (away <= least) [nearest, least] = [dot, away];
  }
  return nearest;
}
