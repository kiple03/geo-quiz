/**
 * The counties and states of "States and counties" (ADR 0069), from `public/data/areas/`:
 * one file per country with its places and maps, loaded when the game is opened, and the small
 * sketches. Shared with `data/areas.ts` (so imports need `.ts` extensions).
 */
import { typedKey } from '../game/typing/typedKey.ts';
import { PLANES } from '../map/planes.ts';
import type { Country, WorldTopology } from './types.ts';
import { parseWorld } from './validate.ts';

/** The countries whose places the game asks about, Norway first. */
export const AREA_COUNTRIES = ['no', 'us'] as const;
export type AreaCountry = (typeof AREA_COUNTRIES)[number];

/** The tints of the found places on a map; neighbours differ. */
export const AREA_TINTS = ['rose', 'sage', 'lilac', 'ochre'] as const;
export type AreaTint = (typeof AREA_TINTS)[number];

/** A county or state. */
export interface Area {
  /** "NO-46", "US-CA" (ISO 3166-2). */
  id: string;
  name: string;
  /** Other names that count when typed: "Finnmárku". */
  otherNames?: string[];
  tint: AreaTint;
}

export interface Areas {
  country: AreaCountry;
  places: readonly Area[];
  /** The country's map, then the ones in boxes beside it: Alaska and Hawaii. */
  maps: readonly [WorldTopology, ...WorldTopology[]];
}

/** A country as a small drawing, for the home and start pages: its places as SVG path data, in px. */
export interface AreaSketch {
  width: number;
  height: number;
  /** In the order of their ids. */
  places: string[];
}
export type AreaSketches = Readonly<Record<AreaCountry, AreaSketch>>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;
const isText = (value: unknown): value is string => typeof value === 'string' && value !== '';

const isArea = (value: unknown): value is Area =>
  isRecord(value) &&
  isText(value.id) &&
  isText(value.name) &&
  (value.otherNames === undefined ||
    (Array.isArray(value.otherNames) && value.otherNames.every(isText))) &&
  AREA_TINTS.includes(value.tint as AreaTint);

/** Checks a country's file and returns it typed. */
export function parseAreas(data: unknown): Areas {
  const fail = (what: string) => new Error(`The map's data is invalid: ${what}`);
  if (!isRecord(data) || !AREA_COUNTRIES.includes(data.country as AreaCountry)) {
    throw fail('no country');
  }
  const { country, places, maps } = data;
  if (!Array.isArray(places) || places.length === 0 || !places.every(isArea)) throw fail('places');
  if (!Array.isArray(maps) || maps.length === 0) throw fail('maps');
  const worlds = maps.map((map) => {
    const world = parseWorld(map);
    if (!world.plane || !(world.plane in PLANES)) throw fail('a map without its projection');
    return world;
  });
  const drawn = new Set(worlds.flatMap((w) => w.objects.world.geometries.map((g) => g.id)));
  const owners = new Map<string, string>();
  for (const { id, name, otherNames = [] } of places) {
    if (!drawn.has(id)) throw fail(`${id} is on no map`);
    for (const key of new Set([name, ...otherNames].map(typedKey))) {
      if (owners.has(key)) throw fail(`"${key}" names both ${owners.get(key)} and ${id}`);
      owners.set(key, id);
    }
  }
  return {
    country: country as AreaCountry,
    places,
    maps: worlds as [WorldTopology, ...WorldTopology[]],
  };
}

/** Checks sketches.json and returns it typed. */
export function parseSketches(data: unknown): AreaSketches {
  for (const country of AREA_COUNTRIES) {
    const sketch = isRecord(data) ? data[country] : undefined;
    if (
      !isRecord(sketch) ||
      typeof sketch.width !== 'number' ||
      typeof sketch.height !== 'number' ||
      !Array.isArray(sketch.places) ||
      !sketch.places.every(isText)
    ) {
      throw new Error("The countries' sketches are invalid.");
    }
  }
  return data as AreaSketches;
}

/**
 * A place in the shape of a country, so the games' parts (questions, typing, results) take it
 * as it is. Only its id and names say anything.
 */
export const asCountry = ({ id, name, otherNames }: Area): Country => ({
  id,
  iso2: '',
  name,
  officialName: name,
  ...(otherNames ? { otherNames } : {}),
  capitals: [],
  capitalPositions: [],
  region: '',
  subregion: '',
  unMember: false,
  independent: false,
  isCountry: true,
  area: 0,
  latlng: [0, 0],
});
