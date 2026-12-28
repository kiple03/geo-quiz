/**
 * The shapes of the Outlines game (ADR 0076), from `public/data/outlines/`: every country's,
 * loaded with the game, and the few on the home page. Shared with `data/outlines.ts` (so imports
 * need `.ts` extensions).
 */

/** The longer side of a shape, in its own units. */
export const OUTLINE_SIZE = 1000;

export interface Outline {
  width: number;
  height: number;
  /** The land, as path data. */
  d: string;
  /** Islands so small that they need a heavier line to be seen. */
  scattered?: true;
}

/** By country id. */
export type Outlines = ReadonlyMap<string, Outline>;

/**
 * Places without a good shape, which the game leaves out: the source draws Nauru with nine points,
 * and the territories as coarsely, or as a few dots far apart. The build fails when a place is
 * neither here nor drawn.
 */
export const NO_OUTLINE: ReadonlySet<string> = new Set([
  'NRU',
  ...['COK', 'IOT', 'MNP', 'MSR', 'NFK', 'NIU', 'PCN', 'SHN', 'WLF'],
]);

export const hasOutline = (id: string) => !NO_OUTLINE.has(id);

/** The countries on the game's home tile, one per region choice (`screens/home/tileSamples.ts`). */
export const TILE_OUTLINES = ['ITA', 'ZAF', 'CAN', 'JPN', 'GBR', 'NZL'] as const;
export type TileOutline = (typeof TILE_OUTLINES)[number];

const isSide = (v: unknown) => Number.isInteger(v) && Number(v) > 0 && Number(v) <= OUTLINE_SIZE;

/** Checks a file of outlines and returns them; throws with what is wrong. */
export function parseOutlines(data: unknown): Outlines {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    throw new Error('The outlines are invalid: expected an object');
  }
  const entries = Object.entries(data as Record<string, Partial<Outline> | null>);
  for (const [id, outline] of entries) {
    const { width, height, d } = outline ?? {};
    if (!isSide(width) || !isSide(height) || typeof d !== 'string' || !d.startsWith('M')) {
      throw new Error(`The outlines are invalid: ${id}`);
    }
  }
  return new Map(entries as [string, Outline][]);
}
