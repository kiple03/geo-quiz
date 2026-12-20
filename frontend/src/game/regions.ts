import type { GeoBox } from '../map/geometry';

/** The atlas tints (`--tint-*` in index.css). The game tiles use the first four. */
export type AtlasTint = 'rose' | 'ochre' | 'sage' | 'lilac' | 'amber' | 'sky';

/** A region the player can limit a round to (ADR 0006). */
export interface Region {
  /** The `Country.region` value it stands for, as stored in `RoundConfig.regions`. */
  name: string;
  /** Used in the URL, e.g. `?region=europe`. */
  slug: string;
  /** What the menu and the game screen show. */
  label: string;
  /**
   * Where the map starts, in degrees. Picked by hand rather than computed from the
   * countries: Russia (Europe) reaches the Pacific, France and Norway have far-off
   * parts. One across 180° (Oceania) has an east of more than 180.
   */
  frame: GeoBox;
  /**
   * `[longitude, latitude]` a start screen's globe turns to (ADR 0018, Screens), picked
   * by hand so the region shows whole: not the frame's middle (the Americas').
   */
  centre: [number, number];
  /** Its colour on the home page's region book: each region has its own. */
  tint: AtlasTint;
}

/**
 * The regions offered in the menu, in menu order. Antarctic (4 entries) is left out: a
 * 4-question round would feel broken, so those entries are only asked in world rounds.
 */
export const REGIONS: readonly Region[] = [
  // Reaches 75°E for the British Indian Ocean Territory.
  {
    name: 'Africa',
    slug: 'africa',
    tint: 'rose',
    label: 'Africa',
    centre: [18, 2],
    frame: [
      [-26, -36],
      [75, 38],
    ],
  },
  {
    name: 'Americas',
    slug: 'americas',
    tint: 'sage',
    label: 'Americas',
    centre: [-78, 8],
    frame: [
      [-170, -56],
      [-30, 84],
    ],
  },
  {
    name: 'Asia',
    slug: 'asia',
    tint: 'amber',
    label: 'Asia',
    centre: [92, 32],
    frame: [
      [25, -11],
      [150, 56],
    ],
  },
  // Russia's main part goes on to the Pacific; the frame shows its European side.
  {
    name: 'Europe',
    slug: 'europe',
    tint: 'lilac',
    label: 'Europe',
    centre: [14, 52],
    frame: [
      [-25, 34],
      [50, 72],
    ],
  },
  // To 155°W, so all its countries are in view (Kiribati's largest island is at 157°W). Not
  // to French Polynesia and Pitcairn, which would make it much smaller on a phone (ADR 0043).
  {
    name: 'Oceania',
    slug: 'oceania',
    tint: 'sky',
    label: 'Oceania',
    centre: [148, -22],
    frame: [
      [110, -48],
      [205, 22],
    ],
  },
];

/** Where the globe turns for the whole world: the Atlantic side, Africa and Europe in the middle. */
export const WORLD_CENTRE: [number, number] = [10, 20];

/** The whole world's colour on the region book, unlike every region's. */
export const WORLD_TINT: AtlasTint = 'ochre';

export function findRegionBySlug(slug: string): Region | undefined {
  const wanted = slug.trim().toLowerCase();
  return REGIONS.find((region) => region.slug === wanted);
}

export function findRegionByName(name: string): Region | undefined {
  return REGIONS.find((region) => region.name === name);
}

/** How a round's regions read, e.g. "Europe" or "Africa, Asia"; null for the world. */
export function regionsLabel(names: readonly string[]): string | null {
  if (names.length === 0) return null;
  return names.map((name) => findRegionByName(name)?.label ?? name).join(', ');
}

const widthOf = ([[west], [east]]: GeoBox) => east - west;

/** The box round two frames: the narrower way round the globe. */
function around([[w0, s0], [e0, n0]]: GeoBox, [[w1, s1], [e1, n1]]: GeoBox): GeoBox {
  const boxes = [-360, 0, 360].map((turn): GeoBox => [
    [Math.min(w0, w1 + turn), Math.min(s0, s1)],
    [Math.max(e0, e1 + turn), Math.max(n0, n1)],
  ]);
  return boxes.reduce((best, box) => (widthOf(box) < widthOf(best) ? box : best), boxes[1]);
}

/**
 * The area the map starts on for these regions: one frame, or the box around several, which
 * may go across 180°. Undefined for the whole world (also when they reach all the way
 * round), or if a region has no frame.
 */
export function regionsFrame(names: readonly string[]): GeoBox | undefined {
  const frames = names.map((name) => findRegionByName(name)?.frame);
  if (frames.length === 0 || frames.some((frame) => !frame)) return undefined;
  const frame = (frames as GeoBox[]).reduce(around);
  return widthOf(frame) < 360 ? frame : undefined;
}
