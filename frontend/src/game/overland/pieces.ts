import type { CountryDetail } from '../../map/detail';

/** The parts of countries that lie apart, which a line goes by where neighbours meet only there. Pure. */
export interface Piece {
  name: string;
  /** An island that others have a part of too, so it isn't all "part of" this country. */
  shared?: true;
  /** The country it is part of. */
  of: string;
  /** A point in it, for the line. */
  at: readonly [lon: number, lat: number];
  /** Where its name has the most room: over the sea, or off the line. */
  side: 'left' | 'above' | 'below';
  /** Zoomed out further than this (px a map unit), its name would lie over other countries. */
  least: number;
}

/** The part of Borneo that both Brunei and Indonesia border. */
const BORNEO = { name: 'Borneo', shared: true, of: 'MYS', at: [113.2, 2.6], least: 1.5 } as const;

/**
 * By the two neighbours: a straight line would cross a country that isn't on the route (Angola to
 * Congo is through Cabinda, not DR Congo), or only sea. Russia to Lithuania stays straight: by Kaliningrad it
 * would double back.
 */
const BY_WAY_OF: Readonly<Record<string, Piece>> = {
  'AGO-COG': { name: 'Cabinda', of: 'AGO', at: [12.45, -4.75], side: 'left', least: 1 },
  'POL-RUS': { name: 'Kaliningrad', of: 'RUS', at: [21.3, 54.7], side: 'above', least: 3.5 },
  'BRN-MYS': { ...BORNEO, side: 'below' },
  'IDN-MYS': { ...BORNEO, side: 'above' },
  'IDN-TLS': {
    name: 'Timor',
    shared: true,
    of: 'IDN',
    at: [124.3, -9.6],
    side: 'below',
    least: 1.5,
  },
  'IDN-PNG': {
    name: 'New Guinea',
    shared: true,
    of: 'IDN',
    at: [138.8, -4.4],
    side: 'above',
    least: 1.5,
  },
  'AZE-TUR': { name: 'Nakhchivan', of: 'AZE', at: [45.4, 39.25], side: 'below', least: 3.5 },
};

export const pieceBetween = (a: string, b: string): Piece | undefined =>
  BY_WAY_OF[[a, b].sort().join('-')];

/** Whether a point is inside a closed ring. */
function isInside([x, y]: readonly [number, number], ring: readonly (readonly number[])[]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [[x0, y0], [x1, y1]] = [ring[i], ring[j]];
    if (y0 > y !== y1 > y && x < ((x1 - x0) * (y - y0)) / (y1 - y0) + x0) inside = !inside;
  }
  return inside;
}

type Point = readonly [x: number, y: number];

const pointsOf = (ring: string) =>
  ring
    .replace(/[MZ]/g, '')
    .split('L')
    .map((at) => at.split(',').map(Number));

/** The ring round a point, of a land's path data (`pathFor`: only M, L and Z). */
export const ringRound = (d: string, point: Point): string | undefined =>
  d.split(/(?=M)/).find((ring) => isInside(point, pointsOf(ring)));

/** Map units that a coast's detail may lie off the map's own shape. */
const OFF = 1.5;

/** Whether two rings reach as far on every side. */
function reachAlike(a: string, b: string): boolean {
  const [one, other] = [a, b].map((ring) => {
    const points = pointsOf(ring);
    return [0, 1].flatMap((i) => {
      const all = points.map((at) => at[i]);
      return [Math.min(...all), Math.max(...all)];
    });
  });
  return one.every((side, i) => Math.abs(side - other[i]) < OFF);
}

/**
 * The outline of the piece round a point, in the detail that is shown. None where a cell of the
 * detail cuts through the piece (New Guinea), or the cut would be drawn as a coast.
 */
export function outlineRound(
  d: string,
  finer: CountryDetail | undefined,
  point: Point,
): string | undefined {
  const own = ringRound(d, point);
  const ring = finer && ringRound(finer.fill, point);
  // Without a ring in the detail, its file isn't loaded, and the country's own shape shows.
  if (!ring) return finer && !finer.clip ? undefined : own;
  return finer.clip && !(own && reachAlike(own, ring)) ? undefined : ring;
}

/** The second line of a piece's name: "part of Angola", "Malaysia’s part". */
export const partOf = ({ shared }: Piece, country: string) =>
  shared ? `${country}’s part` : `part of ${country}`;
