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

/** The ring round a point, of a land's path data (`pathFor`: only M, L and Z). */
export function ringRound(d: string, point: readonly [number, number]): string | undefined {
  return d.split(/(?=M)/).find((ring) =>
    isInside(
      point,
      ring
        .replace(/[MZ]/g, '')
        .split('L')
        .map((at) => at.split(',').map(Number)),
    ),
  );
}

/** The second line of a piece's name: "part of Angola", "Malaysia’s part". */
export const partOf = ({ shared }: Piece, country: string) =>
  shared ? `${country}’s part` : `part of ${country}`;
