/**
 * Generates the static country dataset for the frontend (ADR 0001, ADR 0002).
 *
 * Inputs (pinned, downloaded once into .cache/):
 *   - Natural Earth 1:10m admin-0 countries (geometry, public domain; ADR 0042)
 *   - Natural Earth 1:10m populated places (positions of capitals and cities, the cities' sizes,
 *     public domain)
 *   - mledoze/countries (metadata, ODbL)
 *   - OpenStreetMap, for the outlines of small countries: an exact npm devDependency, and
 *     monaco.json (ODbL; outlines.ts, ADR 0076)
 *   - flag-icons, an exact npm devDependency (flag SVGs, MIT; ADR 0008)
 *
 * Outputs (committed):
 *   - frontend/public/data/countries.json  — metadata, one entry per country on the map
 *   - frontend/public/data/world.topo.json — simplified TopoJSON, geometry id = country id
 *   - frontend/public/data/detail/         — finer shapes per country or piece, and index.json
 *   - frontend/public/data/facts/<id>.json — what a country's page tells, from facts.json
 *   - frontend/public/data/areas/          — counties and states with their maps (areas.ts, ADR 0069)
 *   - frontend/public/data/outlines/       — each country's shape for the Outlines game (outlines.ts)
 *   - frontend/public/data/a-to-z/         — the drawings of the A to Z game (letters.ts)
 *   - frontend/public/data/cities.json     — the cities of the Find the city game (cities.ts)
 *   - frontend/public/data/flags/<id>.svg  — one 4:3 flag per country, plus LICENSE.txt
 *
 * Run with: npm run build (from data/)
 */
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import type { MultiPolygon, Polygon } from 'geojson';
import mapshaper from 'mapshaper';
// Shared with the frontend, so the output and the app agree on one schema.
import type { Country } from '../frontend/src/data/types.ts';
import { parseCountries, parseWorld } from '../frontend/src/data/validate.ts';
import { nameProblems } from '../frontend/src/game/typing/names.ts';
import { WORLD_EAST, WORLD_WEST } from '../frontend/src/map/worldEdge.ts';
import { parseFacts, type CountryFacts } from '../frontend/src/data/facts.ts';
import { buildAreas } from './areas.ts';
import { buildCities } from './cities.ts';
import { buildLetters } from './letters.ts';
import { buildOutlines } from './outlines.ts';
import { LOOK_ALIKE_FLAGS, NO_FLAG, SHARED_FLAGS } from '../frontend/src/data/flags.ts';

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const NATURAL_EARTH_VERSION = 'v5.1.2';
const MLEDOZE_COMMIT = 'fa4f62182d19ff4f8b325cde6387c9cd9d80955a';

const SOURCES = {
  naturalEarth: `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/${NATURAL_EARTH_VERSION}/geojson/ne_10m_admin_0_countries.geojson`,
  mledoze: `https://raw.githubusercontent.com/mledoze/countries/${MLEDOZE_COMMIT}/countries.json`,
  // 1:10m: it has the capitals of more small territories than 1:50m (Avarua, Alofi, ...).
  places: `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/${NATURAL_EARTH_VERSION}/geojson/ne_10m_populated_places_simple.geojson`,
  fullPlaces: `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/${NATURAL_EARTH_VERSION}/geojson/ne_10m_populated_places.geojson`,
};

/** Natural Earth ADM0_A3 codes that differ from mledoze's cca3. */
const NE_TO_CCA3: Record<string, string> = {
  SDS: 'SSD', // South Sudan
  SAH: 'ESH', // Western Sahara
  KOS: 'UNK', // Kosovo
  PSX: 'PSE', // Palestine
  ALD: 'ALA', // Åland Islands
};

/** Shapes with no metadata. Drawn as neutral land, never asked about (ADR 0002). */
const NEUTRAL_LAND = new Set([
  'SOL', // Somaliland
  'CYN', // Northern Cyprus
  'KAS', // Siachen Glacier
  'IOA', // Indian Ocean Territories
  'ATC', // Ashmore and Cartier Islands
  // Sea in 1:50m, so never on the map before 1:10m (ADR 0042). Gibraltar and the U.S. islands
  // have metadata: listed here, they stay neutral instead of becoming new territories.
  'GIB', // Gibraltar
  'UMI', // U.S. Minor Outlying Islands
  'PGA', // Spratly Islands
  'CLP', // Clipperton Island
  'CSI', // Coral Sea Islands
  'BJN', // Bajo Nuevo Bank
  'SER', // Serranilla Bank
  'SCR', // Scarborough Reef
]);

/**
 * 1:10m shapes that are part of a country in 1:50m, merged into it, so the map has the same
 * countries and territories as before (ADR 0042).
 */
const MERGED_INTO: Readonly<Record<string, string>> = {
  WSB: 'CYP', // Akrotiri
  ESB: 'CYP', // Dhekelia
  CNM: 'CYP', // the U.N. buffer zone (12 km² of it are in Northern Cyprus in 1:50m)
  USG: 'CUB', // Guantanamo Bay
  KAB: 'KAZ', // Baikonur
  BRT: 'SDN', // Bir Tawil
  SPI: 'ARG', // Southern Patagonian Ice Field
  BRI: 'ARG', // Brazilian Island
};

/**
 * Capitals Natural Earth's populated places have under another name, by country: the
 * capital's name in mledoze → the place's name in Natural Earth.
 */
const CAPITAL_NAMES_IN_NE: Record<string, Record<string, string>> = {
  AND: { 'Andorra la Vella': 'Andorra' },
  DNK: { Copenhagen: 'København' },
  GRD: { "St. George's": "Saint George's" },
  GUM: { Hagåtña: 'Agana' },
  HKG: { 'City of Victoria': 'Hong Kong' },
  KIR: { 'South Tarawa': 'Tarawa' },
  MNG: { 'Ulan Bator': 'Ulaanbaatar' },
  // The seat of government, in Melekeok State.
  PLW: { Ngerulmud: 'Melekeok' },
  SMR: { 'City of San Marino': 'San Marino' },
  // mledoze names the island; Capitol Hill is the seat of government on it.
  MNP: { Saipan: 'Capitol Hill' },
  // Cockburn Town is the town on Grand Turk island.
  TCA: { 'Cockburn Town': 'Grand Turk' },
  // One settlement on the same cove, a kilometre apart.
  SGS: { 'King Edward Point': 'Grytviken' },
};

/**
 * Capitals Natural Earth's populated places don't have: [longitude, latitude], rounded
 * to 0.01° (about a kilometre). The build checks each lies on its country's shape.
 */
const CAPITAL_POSITIONS: Record<string, Record<string, [number, number]>> = {
  AIA: { 'The Valley': [-63.05, 18.22] },
  ATF: { 'Port-aux-Français': [70.22, -49.35] },
  BLM: { Gustavia: [-62.85, 17.9] },
  ESH: { 'El Aaiún': [-13.2, 27.15] },
  GGY: { 'St. Peter Port': [-2.54, 49.46] },
  // Oyala, the planned capital.
  GNQ: { 'Ciudad de la Paz': [10.82, 1.58] },
  IOT: { 'Diego Garcia': [72.41, -7.31] },
  JEY: { 'Saint Helier': [-2.11, 49.19] },
  MAF: { Marigot: [-63.08, 18.07] },
  // Abandoned after the 1997 eruption, still the capital in law.
  MSR: { Plymouth: [-62.22, 16.71] },
  NFK: { Kingston: [167.96, -29.06] },
  NRU: { Yaren: [166.92, -0.55] },
  PCN: { Adamstown: [-130.1, -25.07] },
  SHN: { Jamestown: [-5.72, -15.92] },
  SPM: { 'Saint-Pierre': [-56.18, 46.78] },
  SXM: { Philipsburg: [-63.05, 18.03] },
  VGB: { 'Road Town': [-64.62, 18.43] },
  VIR: { 'Charlotte Amalie': [-64.93, 18.34] },
  WLF: { 'Mata-Utu': [-176.17, -13.28] },
};

/**
 * Capitals set by hand where the source has only one of several (ADR 0039). The first is
 * the one asked about and shown; all of them count when typed.
 */
const CAPITAL_OVERRIDES: Readonly<Record<string, string[]>> = {
  BOL: ['Sucre', 'La Paz'], // constitutional; seat of government
  LKA: ['Colombo', 'Sri Jayawardenepura Kotte'], // the one players know; legislative
  SWZ: ['Mbabane', 'Lobamba'], // administrative; royal and legislative
};

/**
 * Other names of countries that a typed answer may use (ADR 0039). Not needed here:
 * official names, and names that differ only in what `typedKey` ignores (accents,
 * hyphens, "St" for "Saint", ...). The build fails on a name that means two countries.
 */
const OTHER_NAMES: Readonly<Record<string, string[]>> = {
  ARE: ['UAE', 'Emirates'],
  BIH: ['Bosnia', 'Bosnia-Herzegovina'],
  BRN: ['Brunei Darussalam'],
  CAF: ['CAR'],
  CIV: ["Côte d'Ivoire"],
  COD: ['Democratic Republic of Congo', 'DRC', 'Congo-Kinshasa', 'Congo DR'],
  COG: ['Republic of Congo', 'Congo-Brazzaville'],
  CPV: ['Cabo Verde'],
  GBR: ['UK', 'Great Britain', 'Britain'],
  MKD: ['Macedonia'],
  MMR: ['Burma'],
  NLD: ['Holland'],
  NZL: ['NZ'],
  PNG: ['PNG'],
  PRK: ['DPRK'],
  SUR: ['Surinam'],
  SWZ: ['Swaziland'],
  TLS: ['East Timor'],
  TUR: ['Turkey'],
  USA: ['USA', 'US', 'America'],
  VAT: ['Vatican', 'Holy See'],
  // Short forms.
  ATG: ['Antigua'],
  KNA: ['Saint Kitts'],
  STP: ['São Tomé'],
  TTO: ['Trinidad'],
  VCT: ['Saint Vincent'],
  // Territories.
  ATF: ['French Southern Territories'],
  BLM: ['Saint Barts'],
  CYM: ['Caymans'],
  FLK: ['Falklands'],
  FRO: ['Faeroe Islands', 'Faroes'],
  HMD: ['Heard Island'],
  MAC: ['Macao'],
  MNP: ['Northern Marianas'],
  PCN: ['Pitcairn'],
  SHN: ['Saint Helena'],
  SXM: ['Saint Maarten'],
  TCA: ['Turks and Caicos'],
  VIR: ['US Virgin Islands'],
};

/** Other names of capitals that a typed answer may use (ADR 0039), by capital. */
const CAPITAL_NAMES: Readonly<Record<string, Record<string, string[]>>> = {
  CHE: { Bern: ['Berne'] },
  DJI: { Djibouti: ['Djibouti City'] },
  IND: { 'New Delhi': ['Delhi'] },
  KIR: { 'South Tarawa': ['Tarawa'] },
  KWT: { 'Kuwait City': ['Kuwait'] },
  LKA: { 'Sri Jayawardenepura Kotte': ['Kotte', 'Sri Jayewardenepura Kotte'] },
  LUX: { Luxembourg: ['Luxembourg City'] },
  MMR: { Naypyidaw: ['Nay Pyi Taw'] },
  MNG: { 'Ulan Bator': ['Ulaanbaatar'] },
  PLW: { Ngerulmud: ['Melekeok'] },
  SMR: { 'City of San Marino': ['San Marino'] },
  UKR: { Kyiv: ['Kiev'] },
  USA: { 'Washington D.C.': ['Washington'] },
  VAT: { 'Vatican City': ['Vatican'] },
  // Territories.
  ESH: { 'El Aaiún': ['Laayoune'] },
  FLK: { Stanley: ['Port Stanley'] },
  HKG: { 'City of Victoria': ['Victoria', 'Hong Kong'] },
  MNP: { Saipan: ['Capitol Hill'] },
  SGS: { 'King Edward Point': ['Grytviken'] },
  TCA: { 'Cockburn Town': ['Grand Turk'] },
};

/**
 * Cities that count when typed though the data doesn't call them the capital (ADR 0039):
 * the capital until recently, the place the government sits, or a disputed capital, where
 * the game takes no side. Not seats of government that are a known trap (The Hague).
 */
const OTHER_CITIES: Readonly<Record<string, string[]>> = {
  BEN: ['Cotonou'],
  CIV: ['Abidjan'],
  GNQ: ['Malabo'], // the capital until January 2026
  ISR: ['Tel Aviv'],
  MSR: ['Brades'], // Plymouth is abandoned
  PSE: ['Jerusalem', 'East Jerusalem'],
};

/** A capital may lie this far (degrees) outside its country's shape's bounding box. */
const CAPITAL_BOX_MARGIN = 0.1;

/**
 * The map's shapes (ADR 0042): 1:10m simplified (Visvalingam, metres) to about the size of
 * 1:50m before, ~110 KB gzipped. They look right up to 8× the whole-world view.
 */
const MAP_INTERVAL_M = 7000;

/**
 * The detail's tolerance (Douglas–Peucker, metres): a quarter of a screen pixel at the
 * deepest zoom (ADR 0042). 250 if the deepest zoom stays at MAX_ZOOM 32.
 */
const DETAIL_TOLERANCE_M = 125;

/** A detail file bigger than this, gzipped, is cut into pieces (ADR 0042). */
const DETAIL_MAX_BYTES = 40 * 1024;

/** The quantization step of detail files, in degrees (about 20 m). */
const DETAIL_STEP_DEG = 0.0002;

/** How far a piece's fill reaches past its cell, in degrees (about 200 m), so no seam shows. */
const PIECE_OVERLAP_DEG = 0.002;

const ROOT = path.resolve(import.meta.dirname, '..');
const CACHE_DIR = path.join(import.meta.dirname, '.cache');
const OUT_DIR = path.join(ROOT, 'frontend', 'public', 'data');
const FLAGS_OUT_DIR = path.join(OUT_DIR, 'flags');
const AREAS_OUT_DIR = path.join(OUT_DIR, 'areas');
const OUTLINES_OUT_DIR = path.join(OUT_DIR, 'outlines');
const LETTERS_OUT_DIR = path.join(OUT_DIR, 'a-to-z');
const FACTS_OUT_DIR = path.join(OUT_DIR, 'facts');
const DETAIL_OUT_DIR = path.join(OUT_DIR, 'detail');
/** flag-icons' 4:3 SVGs, named by lower-case ISO alpha-2 code (the version is in package.json). */
const FLAG_ICONS_DIR = path.join(import.meta.dirname, 'node_modules', 'flag-icons');

// ---------------------------------------------------------------------------
// Source types (only the fields we use)
// ---------------------------------------------------------------------------

interface MledozeCountry {
  cca2: string;
  cca3: string;
  name: { common: string; official: string };
  capital?: string[];
  region: string;
  subregion?: string;
  independent?: boolean | null;
  unMember: boolean;
  area: number;
  latlng: [number, number];
  /** cca3 codes of its land neighbours. */
  borders: string[];
}

interface PlaceProperties {
  name: string;
  nameascii: string | null;
  namealt: string | null;
  adm0_a3: string;
  featurecla: string;
  longitude: number;
  latitude: number;
}

interface GeoFeature {
  type: 'Feature';
  properties: Record<string, unknown>;
  geometry: unknown;
}

interface FeatureCollection {
  type: 'FeatureCollection';
  features: GeoFeature[];
}

// ---------------------------------------------------------------------------
// Steps
// ---------------------------------------------------------------------------

/**
 * Returns the parsed JSON at `url`, cached in .cache/. A download is only cached once it
 * parses, and is written via a temp file, so a failed or partial download is never
 * cached.
 */
async function download<T>(name: string, url: string): Promise<T> {
  const file = path.join(CACHE_DIR, name);
  if (existsSync(file)) {
    return JSON.parse(await readFile(file, 'utf8')) as T;
  }

  console.log(`Downloading ${url}`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed (${res.status}): ${url}`);
  const text = await res.text();
  let data: T;
  try {
    data = JSON.parse(text) as T;
  } catch {
    throw new Error(`Download is not valid JSON: ${url}`);
  }

  await mkdir(CACHE_DIR, { recursive: true });
  await writeFile(`${file}.tmp`, text);
  await rename(`${file}.tmp`, file);
  return data;
}

/**
 * Places the source doesn't mark independent that the games count as countries
 * (`Country.isCountry`, ADR 0027): each is recognised as a state by many countries, and
 * players expect it in a countries quiz. Palestine, Taiwan, Kosovo.
 */
const COUNTED_AS_COUNTRIES: ReadonlySet<string> = new Set(['PSE', 'TWN', 'UNK']);

/** `{ [field]: value }`, or nothing when there is no value: empty fields are left out. */
const optional = <K extends string, V>(field: K, value: V | undefined) =>
  (value === undefined ? {} : { [field]: value }) as { [key in K]?: V };

function toCountry(c: MledozeCountry): Country {
  return {
    id: c.cca3,
    iso2: c.cca2,
    name: c.name.common,
    officialName: c.name.official,
    ...optional('otherNames', OTHER_NAMES[c.cca3]),
    capitals: CAPITAL_OVERRIDES[c.cca3] ?? c.capital ?? [],
    capitalPositions: [], // filled in by placeCapitals
    ...optional('capitalNames', CAPITAL_NAMES[c.cca3]),
    ...optional('otherCities', OTHER_CITIES[c.cca3]),
    region: c.region,
    subregion: c.subregion ?? '',
    unMember: c.unMember,
    independent: c.independent ?? false,
    isCountry: (c.independent ?? false) || COUNTED_AS_COUNTRIES.has(c.cca3),
    area: c.area,
    latlng: c.latlng,
  };
}

/**
 * Matches shapes to metadata. Returns the countries, plus a new collection whose
 * features carry only an `id` (the country's cca3, or the NE code for neutral land).
 * Fails loudly if a shape or a UN member can't be matched. Does not modify `world`.
 */
function join(world: FeatureCollection, metadata: MledozeCountry[]) {
  const byCca3 = new Map(metadata.map((c) => [c.cca3, c]));
  const countries: Country[] = [];
  const shapes: GeoFeature[] = [];
  const seen = new Set<string>();
  const errors: string[] = [];

  for (const feature of world.features) {
    const neCode = String(feature.properties.ADM0_A3);
    const neName = String(feature.properties.NAME);
    const withId = (id: string): GeoFeature => ({ ...feature, properties: { id } });

    if (NEUTRAL_LAND.has(neCode)) {
      shapes.push(withId(neCode));
      continue;
    }
    if (MERGED_INTO[neCode]) {
      // Joined to its country's shape by `buildMaps`.
      shapes.push(withId(MERGED_INTO[neCode]));
      continue;
    }

    const cca3 = NE_TO_CCA3[neCode] ?? neCode;
    const meta = byCca3.get(cca3);
    if (!meta) {
      errors.push(`Shape ${neCode} (${neName}) has no metadata. Add an alias or mark it neutral.`);
      continue;
    }
    if (seen.has(cca3)) {
      errors.push(`Country ${cca3} matched more than one shape (again at ${neCode}).`);
      continue;
    }
    seen.add(cca3);
    shapes.push(withId(cca3));
    countries.push(toCountry(meta));
  }

  for (const c of metadata) {
    if (c.unMember && !seen.has(c.cca3)) {
      errors.push(`UN member ${c.cca3} (${c.name.common}) has no shape.`);
    }
  }
  for (const id of COUNTED_AS_COUNTRIES) {
    const listed = countries.find((c) => c.id === id);
    if (!listed) errors.push(`COUNTED_AS_COUNTRIES: ${id} is not in the data.`);
    else if (listed.independent) {
      errors.push(`COUNTED_AS_COUNTRIES: ${id} is independent now. Remove it from the list.`);
    }
  }

  if (errors.length > 0) {
    throw new Error(`Join failed:\n  ${errors.join('\n  ')}`);
  }

  countries.sort((a, b) => a.name.localeCompare(b.name, 'en'));
  const shapesCollection: FeatureCollection = { type: 'FeatureCollection', features: shapes };
  return { countries, shapes: shapesCollection };
}

/**
 * Gives every country its land neighbours among `countries`. The source's one-sided
 * entries are dropped (it gives Sri Lanka a border with India, but not India one with Sri
 * Lanka). `metadata` has a few places with no shape (French Guiana), which are left out.
 */
function addBorders(countries: Country[], metadata: MledozeCountry[]): void {
  const listed = new Map(metadata.map((c) => [c.cca3, new Set(c.borders)]));
  const ids = new Set(countries.map((c) => c.id));
  for (const country of countries) {
    const borders = [...(listed.get(country.id) ?? [])]
      .filter((id) => ids.has(id) && listed.get(id)?.has(country.id))
      .sort();
    if (borders.length > 0) country.borders = borders;
  }
}

/** Fails if the hand-kept names are for an unknown country, or can't be told apart. */
function checkNames(countries: Country[]): void {
  const ids = new Set(countries.map((c) => c.id));
  const lists = { CAPITAL_OVERRIDES, OTHER_NAMES, CAPITAL_NAMES, OTHER_CITIES };
  const errors = Object.entries(lists).flatMap(([list, entries]) =>
    Object.keys(entries)
      .filter((id) => !ids.has(id))
      .map((id) => `${list}: ${id} is not in the data.`),
  );
  errors.push(...nameProblems(countries));
  if (errors.length > 0) throw new Error(`Names failed:\n  ${errors.join('\n  ')}`);
}

/** How place names are compared: without accents, case, spaces or punctuation. */
const placeKey = (name: string) =>
  name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

/**
 * Fails if the places on the map changed: a new or lost country or territory, or one that
 * changed region or `isCountry`. A new source (1:10m, ADR 0042) must not quietly add places.
 * Set ALLOW_NEW_PLACES=1 to accept a change on purpose.
 */
function checkSamePlaces(countries: Country[]): void {
  const file = path.join(OUT_DIR, 'countries.json');
  if (process.env.ALLOW_NEW_PLACES === '1' || !existsSync(file)) return;
  const key = (c: Country) => `${c.id} ${c.region} ${c.isCountry ? 'country' : 'territory'}`;
  const before = new Set((JSON.parse(readFileSync(file, 'utf8')) as Country[]).map(key));
  const after = new Set(countries.map(key));
  const added = [...after].filter((k) => !before.has(k));
  const lost = [...before].filter((k) => !after.has(k));
  if (added.length > 0 || lost.length > 0) {
    throw new Error(
      `The places on the map changed (ALLOW_NEW_PLACES=1 if on purpose):\n` +
        `  new: ${added.join(', ') || 'none'}\n  gone: ${lost.join(', ') || 'none'}`,
    );
  }
}

/** Natural Earth's place classes, the most capital-like first, for names found twice. */
const PLACE_CLASSES = ['Admin-0 capital', 'Admin-0 capital alt', 'Admin-0 region capital'];
const classRank = (place: PlaceProperties) => {
  const rank = PLACE_CLASSES.indexOf(place.featurecla);
  return rank === -1 ? PLACE_CLASSES.length : rank;
};

/** The [minLon, minLat, maxLon, maxLat] of a GeoJSON geometry's coordinates. */
function geometryBox(geometry: unknown): [number, number, number, number] {
  const box: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
  const visit = (value: unknown): void => {
    if (!Array.isArray(value)) return;
    if (typeof value[0] === 'number') {
      const [lon, lat] = value as number[];
      box[0] = Math.min(box[0], lon);
      box[1] = Math.min(box[1], lat);
      box[2] = Math.max(box[2], lon);
      box[3] = Math.max(box[3], lat);
      return;
    }
    value.forEach(visit);
  };
  visit((geometry as { coordinates?: unknown }).coordinates);
  return box;
}

/**
 * Gives every capital its [lon, lat] (backlog item 8): Natural Earth's populated place
 * of that name in that country, else `CAPITAL_POSITIONS`. Fails loudly if a capital has
 * neither, or lies off its country's shape (a typo, or a town of the same name).
 */
function placeCapitals(
  countries: Country[],
  shapes: FeatureCollection,
  places: FeatureCollection,
): void {
  const placesByCountry = new Map<string, PlaceProperties[]>();
  for (const { properties } of places.features) {
    const place = properties as unknown as PlaceProperties;
    const cca3 = NE_TO_CCA3[place.adm0_a3] ?? place.adm0_a3;
    placesByCountry.set(cca3, [...(placesByCountry.get(cca3) ?? []), place]);
  }
  const boxes = new Map<string, [number, number, number, number]>();
  for (const f of shapes.features) {
    const id = String(f.properties.id);
    const [w, s, e, n] = geometryBox(f.geometry);
    const box = boxes.get(id);
    boxes.set(
      id,
      box
        ? [Math.min(box[0], w), Math.min(box[1], s), Math.max(box[2], e), Math.max(box[3], n)]
        : [w, s, e, n],
    );
  }
  const round = (n: number) => Math.round(n * 1000) / 1000;
  const errors: string[] = [];

  for (const country of countries) {
    country.capitalPositions = country.capitals.flatMap((capital): [number, number][] => {
      const handKept = CAPITAL_POSITIONS[country.id]?.[capital];
      const key = placeKey(CAPITAL_NAMES_IN_NE[country.id]?.[capital] ?? capital);
      const place = (placesByCountry.get(country.id) ?? [])
        .filter((p) => [p.name, p.nameascii, p.namealt].some((n) => n && placeKey(n) === key))
        .sort((a, b) => classRank(a) - classRank(b))[0];
      if (handKept && place) {
        errors.push(
          `${country.id} ${capital}: in Natural Earth, remove it from CAPITAL_POSITIONS.`,
        );
      }
      const position: [number, number] | undefined =
        handKept ?? (place && [round(place.longitude), round(place.latitude)]);
      if (!position) {
        errors.push(`${country.id} ${capital}: no position. Add it to CAPITAL_POSITIONS.`);
        return [];
      }
      const [lon, lat] = position;
      const [minLon, minLat, maxLon, maxLat] = boxes.get(country.id) ?? [0, 0, 0, 0];
      const m = CAPITAL_BOX_MARGIN;
      const off = lon < minLon - m || lon > maxLon + m || lat < minLat - m || lat > maxLat + m;
      if (off)
        errors.push(`${country.id} ${capital}: [${lon}, ${lat}] is off the country's shape.`);
      return [position];
    });
  }

  if (errors.length > 0) {
    throw new Error(`Capital positions failed:\n  ${errors.join('\n  ')}`);
  }
}

/** mapshaper's output as text (it gives a string or a buffer). */
function outputText(output: Record<string, string | Uint8Array>, name: string): string {
  const raw = output[name];
  if (raw === undefined) throw new Error(`mapshaper wrote no ${name}`);
  return typeof raw === 'string' ? raw : Buffer.from(raw).toString('utf8');
}

/** TopoJSON with each geometry's id at top level only (id-field copies it there). */
function withoutProperties(topoJson: string): string {
  const topo = JSON.parse(topoJson);
  for (const object of Object.values(topo.objects) as { geometries?: object[] }[]) {
    for (const geometry of object.geometries ?? [])
      delete (geometry as { properties?: unknown }).properties;
  }
  return JSON.stringify(topo);
}

type Box = [number, number, number, number];

/** A file of detail, as listed in `detail/index.json` (ADR 0042). */
interface DetailEntry {
  file: string;
  /** The country (or neutral land) it draws. */
  id: string;
  /**
   * [west, south, east, north] of its land, in degrees from -180 to 180; two for land on
   * both sides of 180°.
   */
  boxes: Box[];
  /**
   * For a piece of a cut country: the cell it fills, in the files' longitudes (up to
   * `WORLD_EAST`). The map's shape is hidden there.
   */
  cell?: Box;
}

const roundOut = ([w, s, e, n]: Box): Box => [
  Math.floor(w * 1000) / 1000,
  Math.floor(s * 1000) / 1000,
  Math.ceil(e * 1000) / 1000,
  Math.ceil(n * 1000) / 1000,
];

/**
 * The boxes of a geometry's land, in common degrees (-180 to 180): one, or one each side of
 * 180° when it has land on both (Fiji, Russia), so a view of one side doesn't load it for
 * the other.
 */
function landBoxes(geometry: unknown): Box[] {
  const { type, coordinates } = geometry as { type: string; coordinates: unknown[] };
  const sides = new Map<'east' | 'west', Box>();
  const add = (side: 'east' | 'west', [w, s, e, n]: Box) => {
    const box = sides.get(side) ?? [Infinity, Infinity, -Infinity, -Infinity];
    sides.set(side, [
      Math.min(box[0], w),
      Math.min(box[1], s),
      Math.max(box[2], e),
      Math.max(box[3], n),
    ]);
  };
  for (const part of type === 'MultiPolygon' ? coordinates : [coordinates]) {
    const [w, s, e, n] = geometryBox({ coordinates: part });
    if (w < 180) add('east', [w, s, Math.min(e, 180), n]);
    if (e > 180) add('west', [Math.max(w, 180) - 360, s, e - 360, n]);
  }
  return [...sides.values()].map(roundOut);
}

/** The quantization that gives `DETAIL_STEP_DEG` steps across a box. */
const quantizationFor = ([w, s, e, n]: Box) =>
  Math.max(1000, Math.ceil(Math.max(e - w, n - s) / DETAIL_STEP_DEG));

/** A whole country's detail file: TopoJSON with object `land`. */
async function detailTopology(land: GeoFeature): Promise<string> {
  const output = await mapshaper.applyCommands(
    '-i land.json -o detail.json format=topojson id-field=id ' +
      `quantization=${quantizationFor(geometryBox(land.geometry))}`,
    { 'land.json': collection([land]) },
  );
  return withoutProperties(outputText(output, 'detail.json'));
}

const collection = (features: object[]) => ({ type: 'FeatureCollection', features });

/** `shape` clipped to a box, or null if nothing of it is inside. */
async function clipped(shape: object, [w, s, e, n]: Box): Promise<GeoFeature | null> {
  const output = await mapshaper.applyCommands(
    `-i shape.json -clip bbox=${w},${s},${e},${n} ` +
      '-o out.json format=geojson geojson-type=FeatureCollection',
    { 'shape.json': collection([shape]) },
  );
  const result = JSON.parse(outputText(output, 'out.json')) as FeatureCollection;
  return result.features.find((f) => f.geometry) ?? null;
}

/**
 * A country's detail files: the whole country, or (when that is over `DETAIL_MAX_BYTES`
 * gzipped) its four quarters, each cut again while it is too big. A piece is filled with
 * no outline: its coast and borders are lines of their own (`coast`), clipped to the cell
 * exactly, while the fill reaches `PIECE_OVERLAP_DEG` into the next cell, so no seam shows.
 */
async function detailFilesOf(
  feature: GeoFeature,
): Promise<{ entry: DetailEntry; content: string }[]> {
  const id = String(feature.properties.id);
  const whole = await detailTopology(feature);
  if (gzipSync(whole).length <= DETAIL_MAX_BYTES) {
    return [
      { entry: { file: `${id}.json`, id, boxes: landBoxes(feature.geometry) }, content: whole },
    ];
  }

  const files: { entry: DetailEntry; content: string }[] = [];
  const cut = async (cell: Box, name: string): Promise<void> => {
    const [w, s, e, n] = cell;
    const o = PIECE_OVERLAP_DEG;
    const fill = await clipped(feature, [w - o, s - o, e + o, n + o]);
    if (!fill) return;
    const fillBox = geometryBox(fill.geometry);
    const quantization = quantizationFor(fillBox);
    // Antarctica's ends at the world's cut are no coast: its lines stop just short of them.
    const short = id === 'ATA' ? 1e-4 : 0;
    const lines = [w + short, s + short, e - short, n];
    // The coast is made from the fill's own arcs, so the file holds each line once.
    const output = await mapshaper.applyCommands(
      `-i land.json -lines + name=coast -clip bbox=${lines} target=coast ` +
        `-o detail.json format=topojson id-field=id quantization=${quantization} target=land,coast`,
      { 'land.json': collection([{ ...fill, properties: { id } }]) },
    );
    const content = withoutProperties(outputText(output, 'detail.json'));
    if (gzipSync(content).length > DETAIL_MAX_BYTES && name.length < 6) {
      const [mx, my] = [(w + e) / 2, (s + n) / 2];
      await cut([w, my, mx, n], `${name}0`);
      await cut([mx, my, e, n], `${name}1`);
      await cut([w, s, mx, my], `${name}2`);
      await cut([mx, s, e, my], `${name}3`);
      return;
    }
    files.push({
      entry: { file: `${id}-${name}.json`, id, boxes: landBoxes(fill.geometry), cell },
      content,
    });
  };
  const [w, s, e, n] = geometryBox(feature.geometry);
  const [mx, my] = [(w + e) / 2, (s + n) / 2];
  await cut([w, my, mx, n], '0');
  await cut([mx, my, e, n], '1');
  await cut([w, s, mx, my], '2');
  await cut([mx, s, e, my], '3');
  return files;
}

/** How far a shape may reach past the world's cut, in degrees (Umnak, an Aleutian island). */
const CUT_TOLERANCE_DEG = 1;

const partsOf = ({ geometry }: GeoFeature): number[][][][] => {
  const { type, coordinates } = geometry as { type: string; coordinates: unknown };
  return (type === 'MultiPolygon' ? coordinates : [coordinates]) as number[][][][];
};

/**
 * Moves the world's cut from 180° to the Bering Strait (ADR 0043): every part of a country
 * goes between `WORLD_WEST` and `WORLD_EAST`, so the two halves of Russia, Fiji and
 * Antarctica lie against each other at 180°, and the merge after this joins them.
 */
async function cutInBeringStrait(world: FeatureCollection): Promise<FeatureCollection> {
  const shifted = (parts: number[][][][]) =>
    parts.map((rings) => {
      // Natural Earth has a few 180.00000000000006.
      const on180 = (lon: number) =>
        Math.abs(Math.abs(lon) - 180) < 1e-9 ? Math.sign(lon) * 180 : lon;
      const tidy = rings.map((ring) => ring.map(([lon, lat]) => [on180(lon), lat]));
      const [w, , e] = geometryBox({ coordinates: tidy });
      const shift = (w + e) / 2 < WORLD_WEST ? 360 : 0;
      return tidy.map((ring) => ring.map(([lon, lat]) => [lon + shift, lat]));
    });
  const features: GeoFeature[] = [];
  for (const feature of world.features) {
    // Antarctica's main part goes all the way round: it is cut first.
    const pieces =
      feature.properties.id === 'ATA'
        ? [
            await clipped(feature, [-180, -90, WORLD_WEST, 90]),
            await clipped(feature, [WORLD_WEST, -90, 180, 90]),
          ]
        : [feature];
    for (const piece of pieces) {
      if (!piece) throw new Error('Antarctica has no land on one side of the cut.');
      const coordinates = shifted(partsOf(piece));
      const [w, , e] = geometryBox({ coordinates });
      if (w < WORLD_WEST - CUT_TOLERANCE_DEG || e > WORLD_EAST + CUT_TOLERANCE_DEG) {
        throw new Error(`${feature.properties.id} lies across the world's cut (${w} to ${e}).`);
      }
      features.push({
        ...piece,
        properties: feature.properties,
        geometry: { type: 'MultiPolygon', coordinates },
      } as GeoFeature);
    }
  }
  return { type: 'FeatureCollection', features };
}

/** The meridian in the middle of the map's files. */
const WORLD_MIDDLE = (WORLD_WEST + WORLD_EAST) / 2;

/** The same shapes with `degrees` added to every longitude. */
const turned = (world: FeatureCollection, degrees: number): FeatureCollection => ({
  ...world,
  features: world.features.map((feature) => ({
    ...feature,
    geometry: {
      type: 'MultiPolygon',
      coordinates: partsOf(feature).map((rings) =>
        rings.map((ring) => ring.map(([lon, lat]) => [lon + degrees, lat])),
      ),
    },
  })),
});

/**
 * The map's shapes and the detail (ADR 0042), from one topology, so the detail's coasts
 * lie on the map's: shapes merged into one per id, then simplified twice.
 */
async function buildMaps(shapes: FeatureCollection) {
  // mapshaper measures on the globe only while longitudes are within ±180: the world is turned
  // to put its cut there, and the results are turned back.
  const world = turned(await cutInBeringStrait(shapes), -WORLD_MIDDLE);
  // Each simplification runs on its own: a second -simplify after a variable one keeps the
  // first one's thresholds. The merge before it is the same in both, so their lines match.
  const merged = (commands: string[]) =>
    mapshaper.applyCommands(['-i world.geojson', '-dissolve2 id', ...commands].join(' '), {
      'world.geojson': world,
    });
  const map = await merged([
    // At most a twentieth of a shape's own size, so a microstate (Vatican City) keeps its form.
    `-simplify variable interval=Math.min(${MAP_INTERVAL_M},Math.sqrt(this.area)/20) keep-shapes`,
    // A step of about 130 m: Natural Earth draws Vatican City 110 m across (ADR 0042).
    '-o world.topo.json format=topojson id-field=id quantization=300000',
  ]);
  const fine = await merged([
    `-simplify dp interval=${DETAIL_TOLERANCE_M} keep-shapes`,
    '-o detail.json format=geojson',
  ]);
  const topology = JSON.parse(withoutProperties(outputText(map, 'world.topo.json')));
  topology.transform.translate[0] += WORLD_MIDDLE;
  const topoJson = JSON.stringify(topology);
  const detail = turned(
    JSON.parse(outputText(fine, 'detail.json')) as FeatureCollection,
    WORLD_MIDDLE,
  );

  const files = new Map<string, string>();
  const entries: DetailEntry[] = [];
  for (const feature of detail.features) {
    for (const { entry, content } of await detailFilesOf(feature)) {
      files.set(entry.file, content);
      entries.push(entry);
    }
  }
  entries.sort((a, b) => a.file.localeCompare(b.file, 'en'));
  // One file per line, like countries.json.
  const index = `{"files": [\n${entries.map((e) => JSON.stringify(e)).join(',\n')}\n]}\n`;
  const finest = new Map(
    detail.features.map((f) => [String(f.properties.id), f.geometry as Polygon | MultiPolygon]),
  );
  return { topoJson, files, index, finest };
}

const kb = (bytes: number) => `${(bytes / 1024).toFixed(0)} KB`;

function sizeReport(name: string, content: string): string {
  return `${name}: ${kb(Buffer.byteLength(content))} (${kb(gzipSync(content).length)} gzipped)`;
}

/**
 * One small file of facts per country, from the hand-kept facts.json (written from the last
 * World Factbook, public domain), so a page loads only its own. Fails on a country without.
 */
async function buildFacts(countries: Country[]): Promise<Map<string, string>> {
  const all = JSON.parse(
    await readFile(path.join(import.meta.dirname, 'facts.json'), 'utf8'),
  ) as Record<string, CountryFacts>;
  const ids = new Set(countries.map((c) => c.id));
  const errors = [
    ...countries.filter((c) => c.isCountry && !all[c.id]).map((c) => `${c.id} has no facts.`),
    ...Object.keys(all)
      .filter((id) => !ids.has(id))
      .map((id) => `Facts for ${id}, which is not a country.`),
  ];
  const files = new Map<string, string>();
  for (const [id, facts] of Object.entries(all)) {
    parseFacts(facts);
    const { compare } = facts.area;
    if (compare && !ids.has(compare)) errors.push(`${id} is compared with ${compare}.`);
    files.set(`${id}.json`, `${JSON.stringify(facts)}\n`);
  }
  if (errors.length > 0) throw new Error(`facts.json:\n${errors.join('\n')}`);
  return files;
}

/** Problems with the rules in flags.ts: unknown ids, or rules that contradict each other. */
function flagRuleProblems(ids: ReadonlySet<string>): string[] {
  const errors: string[] = [];
  const ruleIds = [
    ...NO_FLAG,
    ...Object.keys(SHARED_FLAGS),
    ...Object.values(SHARED_FLAGS),
    ...LOOK_ALIKE_FLAGS.flat(),
  ];
  for (const id of new Set(ruleIds)) {
    if (!ids.has(id)) errors.push(`The flag rules in flags.ts name ${id}, which is not a country.`);
  }
  for (const [id, source] of Object.entries(SHARED_FLAGS)) {
    if (NO_FLAG.has(id)) errors.push(`${id} is in both NO_FLAG and SHARED_FLAGS.`);
    // The flag is someone's own: the source must be asked in flag rounds itself.
    if (NO_FLAG.has(source) || source in SHARED_FLAGS) {
      errors.push(`SHARED_FLAGS: ${id} points at ${source}, which has no flag of its own.`);
    }
  }
  for (const id of LOOK_ALIKE_FLAGS.flat()) {
    if (NO_FLAG.has(id) || id in SHARED_FLAGS) {
      errors.push(`LOOK_ALIKE_FLAGS names ${id}, which is never in a flag round.`);
    }
  }
  return errors;
}

/**
 * One flag per country, by `Country.id`, except NO_FLAG (ADR 0008). Fails if a country
 * has no flag, if the flag rules are inconsistent, or if two flags are identical and
 * not in SHARED_FLAGS (a flag round could not tell them apart). Only byte-identical
 * files are caught: flags drawn with different markup (France and its territories)
 * must be listed by hand. Returns the files to write.
 */
async function buildFlags(countries: Country[]): Promise<Map<string, string>> {
  const errors = flagRuleProblems(new Set(countries.map((c) => c.id)));

  const files = new Map<string, string>();
  const byContent = new Map<string, string[]>();
  for (const country of countries) {
    if (NO_FLAG.has(country.id)) continue;
    const source = path.join(FLAG_ICONS_DIR, 'flags', '4x3', `${country.iso2.toLowerCase()}.svg`);
    if (!existsSync(source)) {
      errors.push(`${country.id} (${country.name}) has no flag. Add it to NO_FLAG in flags.ts.`);
      continue;
    }
    // Each file's root has its own id (`flag-icons-no`); without it, flags that are the
    // same picture compare equal. Not to hide the country: the file name and some
    // internal ids (`ar-a`) still name it.
    const raw = await readFile(source, 'utf8');
    const svg = raw.replace(/ id="flag-icons-[a-z-]+"/, '');
    if (svg === raw) {
      errors.push(`${source} has no flag-icons root id. Did its format change?`);
      continue;
    }
    files.set(`${country.id}.svg`, svg);
    byContent.set(svg, [...(byContent.get(svg) ?? []), country.id]);
  }

  for (const same of byContent.values()) {
    const own = same.filter((id) => !(id in SHARED_FLAGS));
    if (same.length > 1 && own.length > 1) {
      errors.push(`Identical flags: ${same.join(', ')}. List all but one in SHARED_FLAGS.`);
    }
  }

  if (errors.length > 0) throw new Error(`Flags failed:\n  ${errors.join('\n  ')}`);
  // MIT: the licence goes with the copies.
  files.set('LICENSE.txt', await readFile(path.join(FLAG_ICONS_DIR, 'LICENSE'), 'utf8'));
  return files;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

const world = await download<FeatureCollection>(
  `ne_10m_admin_0_countries.${NATURAL_EARTH_VERSION}.geojson`,
  SOURCES.naturalEarth,
);
const metadata = await download<MledozeCountry[]>(
  `mledoze-countries.${MLEDOZE_COMMIT.slice(0, 7)}.json`,
  SOURCES.mledoze,
);

const places = await download<FeatureCollection>(
  `ne_10m_populated_places_simple.${NATURAL_EARTH_VERSION}.geojson`,
  SOURCES.places,
);
const fullPlaces = await download<FeatureCollection>(
  `ne_10m_populated_places.${NATURAL_EARTH_VERSION}.geojson`,
  SOURCES.fullPlaces,
);

const { countries, shapes } = join(world, metadata);
placeCapitals(countries, shapes, places);
addBorders(countries, metadata);
checkNames(countries);
parseCountries(countries); // the same check the frontend applies; throws if invalid
// One country per line: a third smaller than indented, and a change still shows as a line.
const countriesJson = `[\n${countries.map((c) => JSON.stringify(c)).join(',\n')}\n]\n`;
checkSamePlaces(countries);
const { topoJson, files: detailFiles, index: detailIndex, finest } = await buildMaps(shapes);
parseWorld(JSON.parse(topoJson)); // likewise for the map; throws if invalid
const flags = await buildFlags(countries);
const facts = await buildFacts(countries);
const areas = await buildAreas(download);
const outlines = await buildOutlines(countries, finest);
const letters = buildLetters(countries, outlines.get('shapes.json')!);
const cities = buildCities(countries, places, fullPlaces, NE_TO_CCA3, topoJson, finest);

await mkdir(OUT_DIR, { recursive: true });
await writeFile(path.join(OUT_DIR, 'countries.json'), countriesJson);
await writeFile(path.join(OUT_DIR, 'world.topo.json'), topoJson);
await writeFile(path.join(OUT_DIR, 'cities.json'), cities);
// Rewritten from scratch too, so a piece that is no longer cut out does not linger.
await rm(DETAIL_OUT_DIR, { recursive: true, force: true });
await mkdir(DETAIL_OUT_DIR);
await writeFile(path.join(DETAIL_OUT_DIR, 'index.json'), detailIndex);
for (const [name, content] of detailFiles)
  await writeFile(path.join(DETAIL_OUT_DIR, name), content);
// Rewritten from scratch, so a flag that is no longer needed does not linger.
await rm(FLAGS_OUT_DIR, { recursive: true, force: true });
await mkdir(FLAGS_OUT_DIR);
for (const [name, content] of flags) await writeFile(path.join(FLAGS_OUT_DIR, name), content);
await rm(FACTS_OUT_DIR, { recursive: true, force: true });
await mkdir(FACTS_OUT_DIR);
for (const [name, content] of facts) await writeFile(path.join(FACTS_OUT_DIR, name), content);
await mkdir(AREAS_OUT_DIR, { recursive: true });
for (const [name, content] of areas) await writeFile(path.join(AREAS_OUT_DIR, name), content);
await mkdir(OUTLINES_OUT_DIR, { recursive: true });
for (const [name, content] of outlines) {
  await writeFile(path.join(OUTLINES_OUT_DIR, name), content);
}
await mkdir(LETTERS_OUT_DIR, { recursive: true });
for (const [name, content] of letters) await writeFile(path.join(LETTERS_OUT_DIR, name), content);

console.log(
  `Countries: ${countries.length} (${countries.filter((c) => c.unMember).length} UN members, ` +
    `${countries.filter((c) => c.isCountry).length} counted as countries)`,
);
console.log(`Neutral land shapes: ${NEUTRAL_LAND.size}`);
const capitalCount = countries.reduce((n, c) => n + c.capitals.length, 0);
const handKept = Object.values(CAPITAL_POSITIONS).reduce((n, c) => n + Object.keys(c).length, 0);
console.log(`Capitals: ${capitalCount}, ${handKept} placed by hand (CAPITAL_POSITIONS)`);
console.log(sizeReport('countries.json', countriesJson));
console.log(sizeReport('world.topo.json', topoJson));
const detailSizes = [...detailFiles.values()].map((content) => gzipSync(content).length);
console.log(
  `detail/: ${detailFiles.size} files, ${kb(detailSizes.reduce((sum, n) => sum + n, 0))} gzipped in all ` +
    `(largest ${kb(Math.max(...detailSizes))}; loaded when zoomed in), ${sizeReport('index.json', detailIndex)}`,
);
const svgs = [...flags].filter(([name]) => name.endsWith('.svg')).map(([, svg]) => svg);
const largest = Math.max(...svgs.map((svg) => gzipSync(svg).length));
console.log(
  `flags/: ${svgs.length} SVGs, ${kb(svgs.reduce((sum, svg) => sum + Buffer.byteLength(svg), 0))}` +
    ` (largest ${kb(largest)} gzipped; loaded one by one, when shown)`,
);
console.log(`facts/: ${facts.size} files, loaded one by one, when shown`);
for (const [name, content] of areas) console.log(sizeReport(`areas/${name}`, content));
for (const [name, content] of outlines) console.log(sizeReport(`outlines/${name}`, content));
for (const [name, content] of letters) console.log(sizeReport(`a-to-z/${name}`, content));
console.log(sizeReport('cities.json', cities));
