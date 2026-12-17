/**
 * Generates the static country dataset for the frontend (ADR 0001, ADR 0002).
 *
 * Inputs (pinned, downloaded once into .cache/):
 *   - Natural Earth 1:50m admin-0 countries (geometry, public domain)
 *   - Natural Earth 1:10m populated places (capital positions, public domain)
 *   - mledoze/countries (metadata, ODbL)
 *   - flag-icons, an exact npm devDependency (flag SVGs, MIT; ADR 0008)
 *
 * Outputs (committed):
 *   - frontend/public/data/countries.json  — metadata, one entry per country on the map
 *   - frontend/public/data/world.topo.json — simplified TopoJSON, geometry id = country id
 *   - frontend/public/data/flags/<id>.svg  — one 4:3 flag per country, plus LICENSE.txt
 *
 * Run with: npm run build (from data/)
 */
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import mapshaper from 'mapshaper';
// Shared with the frontend, so the output and the app agree on one schema.
import type { Country } from '../frontend/src/data/types.ts';
import { parseCountries, parseWorld } from '../frontend/src/data/validate.ts';
import { nameProblems } from '../frontend/src/game/typing/names.ts';
import { LOOK_ALIKE_FLAGS, NO_FLAG, SHARED_FLAGS } from '../frontend/src/data/flags.ts';

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const NATURAL_EARTH_VERSION = 'v5.1.2';
const MLEDOZE_COMMIT = 'fa4f62182d19ff4f8b325cde6387c9cd9d80955a';

const SOURCES = {
  naturalEarth: `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/${NATURAL_EARTH_VERSION}/geojson/ne_50m_admin_0_countries.geojson`,
  mledoze: `https://raw.githubusercontent.com/mledoze/countries/${MLEDOZE_COMMIT}/countries.json`,
  // 1:10m: it has the capitals of more small territories than 1:50m (Avarua, Alofi, ...).
  places: `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/${NATURAL_EARTH_VERSION}/geojson/ne_10m_populated_places_simple.geojson`,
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
]);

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
 * Capitals on an island the 1:50m map doesn't draw, so off their country's shape. The
 * position is right; the map has the country's other islands only.
 */
const CAPITALS_OFF_MAP = new Set([
  'PCN Adamstown', // Pitcairn Island; the shape is Ducie and Oeno
  'TCA Cockburn Town', // Grand Turk; the shape is the Caicos Islands
]);

/**
 * Percentage of vertices mapshaper keeps. Lower = smaller file, coarser borders. 30 keeps
 * borders sharp up to about 16x zoom (ADR 0004) at ~90 KB gzipped.
 */
const SIMPLIFY_PERCENT = 30;

const ROOT = path.resolve(import.meta.dirname, '..');
const CACHE_DIR = path.join(import.meta.dirname, '.cache');
const OUT_DIR = path.join(ROOT, 'frontend', 'public', 'data');
const FLAGS_OUT_DIR = path.join(OUT_DIR, 'flags');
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
 * Regions set by hand where the source differs from what geography quizzes usually do.
 * Each country has one region. Turkey (Asia in the source) is asked with Europe, as in
 * most quizzes; Russia already is.
 */
const REGION_OVERRIDES: Readonly<Record<string, string>> = { TUR: 'Europe' };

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
    region: REGION_OVERRIDES[c.cca3] ?? c.region,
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

/** Natural Earth's place classes, the most capital-like first, for names found twice. */
const PLACE_CLASSES = ['Admin-0 capital', 'Admin-0 capital alt', 'Admin-0 region capital'];
const classRank = (place: PlaceProperties) => {
  const rank = PLACE_CLASSES.indexOf(place.featurecla);
  return rank === -1 ? PLACE_CLASSES.length : rank;
};

/** The [minLon, minLat, maxLon, maxLat] of a GeoJSON geometry's coordinates. */
function geometryBox(geometry: unknown): [number, number, number, number] {
  const box: [number, number, number, number] = [180, 90, -180, -90];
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
  const boxes = new Map(
    shapes.features.map((f) => [String(f.properties.id), geometryBox(f.geometry)]),
  );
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
      if (off !== CAPITALS_OFF_MAP.has(`${country.id} ${capital}`)) {
        errors.push(
          off
            ? `${country.id} ${capital}: [${lon}, ${lat}] is off the country's shape.`
            : `${country.id} ${capital}: on its shape now, remove it from CAPITALS_OFF_MAP.`,
        );
      }
      return [position];
    });
  }

  if (errors.length > 0) {
    throw new Error(`Capital positions failed:\n  ${errors.join('\n  ')}`);
  }
}

/** Simplifies the shapes and returns TopoJSON with each geometry's id at top level only. */
async function toTopoJson(world: FeatureCollection): Promise<string> {
  const output = await mapshaper.applyCommands(
    [
      '-i world.geojson',
      `-simplify ${SIMPLIFY_PERCENT}% keep-shapes`,
      '-o world.topo.json format=topojson id-field=id quantization=100000',
    ].join(' '),
    { 'world.geojson': world },
  );
  const raw = output['world.topo.json'];
  const topo = JSON.parse(typeof raw === 'string' ? raw : Buffer.from(raw).toString('utf8'));

  // id-field copies `id` to the top level; drop the now-redundant properties.
  for (const geometry of topo.objects.world.geometries) delete geometry.properties;
  return JSON.stringify(topo);
}

const kb = (bytes: number) => `${(bytes / 1024).toFixed(0)} KB`;

function sizeReport(name: string, content: string): string {
  return `${name}: ${kb(Buffer.byteLength(content))} (${kb(gzipSync(content).length)} gzipped)`;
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
  `ne_50m_admin_0_countries.${NATURAL_EARTH_VERSION}.geojson`,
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

const { countries, shapes } = join(world, metadata);
placeCapitals(countries, shapes, places);
addBorders(countries, metadata);
checkNames(countries);
parseCountries(countries); // the same check the frontend applies; throws if invalid
// One country per line: a third smaller than indented, and a change still shows as a line.
const countriesJson = `[\n${countries.map((c) => JSON.stringify(c)).join(',\n')}\n]\n`;
const topoJson = await toTopoJson(shapes);
parseWorld(JSON.parse(topoJson)); // likewise for the map; throws if invalid
const flags = await buildFlags(countries);

await mkdir(OUT_DIR, { recursive: true });
await writeFile(path.join(OUT_DIR, 'countries.json'), countriesJson);
await writeFile(path.join(OUT_DIR, 'world.topo.json'), topoJson);
// Rewritten from scratch, so a flag that is no longer needed does not linger.
await rm(FLAGS_OUT_DIR, { recursive: true, force: true });
await mkdir(FLAGS_OUT_DIR);
for (const [name, content] of flags) await writeFile(path.join(FLAGS_OUT_DIR, name), content);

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
const svgs = [...flags].filter(([name]) => name.endsWith('.svg')).map(([, svg]) => svg);
const largest = Math.max(...svgs.map((svg) => gzipSync(svg).length));
console.log(
  `flags/: ${svgs.length} SVGs, ${kb(svgs.reduce((sum, svg) => sum + Buffer.byteLength(svg), 0))}` +
    ` (largest ${kb(largest)} gzipped; loaded one by one, when shown)`,
);
