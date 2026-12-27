/**
 * The maps of one country's areas (ADR 0069): how each is laid flat. Lambert's equal-area
 * conic, which keeps a country's true shape, unlike the world map's Miller. Data only, shared
 * with `data/areas.ts` (so imports there need `.ts` extensions, and nothing here has any).
 */
export interface Plane {
  /** The two latitudes without distortion. */
  parallels: readonly [number, number];
  /** The longitude in the middle, which points straight up. */
  meridian: number;
  /**
   * What the map is fitted to, `[west, south, east, north]`, where that isn't all its places:
   * Hawaii's small islands go on far to the west.
   */
  fit?: readonly [number, number, number, number];
  /** Degrees between the grid's lines, along and across. */
  grid: readonly [number, number];
  /** A place whose largest part is under this many km² gets a dot while it looks small. */
  smallKm2: number;
  /** Screen readers' name of the map. */
  label: string;
}

export const PLANES = {
  no: {
    parallels: [60, 70],
    meridian: 16,
    grid: [10, 5],
    smallKm2: 1000, // Oslo
    label: 'Map of Norway',
  },
  us: {
    parallels: [29.5, 45.5],
    meridian: -96,
    grid: [10, 5],
    smallKm2: 15_000, // Connecticut, Delaware and Rhode Island
    label: 'Map of the United States',
  },
  'us/alaska': {
    parallels: [55, 65],
    meridian: -154,
    grid: [10, 5],
    smallKm2: 0,
    label: 'Map of Alaska',
  },
  'us/hawaii': {
    parallels: [8, 18],
    meridian: -157,
    fit: [-160.3, 18.85, -154.7, 22.3],
    grid: [5, 5],
    smallKm2: 0,
    label: 'Map of Hawaii',
  },
} as const satisfies Record<string, Plane>;

export type PlaneId = keyof typeof PLANES;

/** A map unit is as much ground as at the world map's equator, so dots, glows and the deepest
 * zoom mean the same on both. */
export const KM_PER_UNIT = 40.075;
