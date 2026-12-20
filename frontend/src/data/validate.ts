// Explicit .ts extension: data/build.ts runs this file directly in Node, which needs it.
import type {
  DegreeBox,
  DetailEntry,
  DetailIndex,
  DetailTopology,
  Country,
  WorldTopology,
} from './types.ts';

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const isString = (v: unknown): v is string => typeof v === 'string';

/** A list of at least one name or id: these fields are left out rather than empty. */
const isStringList = (v: unknown): boolean =>
  Array.isArray(v) && v.length > 0 && v.every((item) => isString(item) && item.length > 0);

const isInRange = (v: unknown, limit: number): boolean =>
  typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= limit;

/** [latitude, longitude], both finite and within ±90 / ±180. */
const isLatLng = (v: unknown): boolean =>
  Array.isArray(v) && v.length === 2 && isInRange(v[0], 90) && isInRange(v[1], 180);

/** [longitude, latitude], both finite and within ±180 / ±90. */
const isLonLat = (v: unknown): boolean =>
  Array.isArray(v) && v.length === 2 && isInRange(v[0], 180) && isInRange(v[1], 90);

/** Returns a list of problems with one country entry; empty when it is valid. */
function countryProblems(v: unknown): string[] {
  if (!isRecord(v)) return ['not an object'];
  const problems: string[] = [];
  const expect = (ok: boolean, field: string) => {
    if (!ok) problems.push(`invalid ${field}`);
  };

  expect(isString(v.id) && /^[A-Z]{3}$/.test(v.id), 'id');
  expect(isString(v.iso2) && /^[A-Z]{2}$/.test(v.iso2), 'iso2');
  expect(isString(v.name) && v.name.length > 0, 'name');
  expect(isString(v.officialName), 'officialName');
  expect(Array.isArray(v.capitals) && v.capitals.every(isString), 'capitals');
  // One position per capital.
  expect(
    Array.isArray(v.capitalPositions) &&
      v.capitalPositions.every(isLonLat) &&
      Array.isArray(v.capitals) &&
      v.capitalPositions.length === v.capitals.length,
    'capitalPositions',
  );
  for (const field of ['otherNames', 'otherCities', 'borders']) {
    expect(v[field] === undefined || isStringList(v[field]), field);
  }
  expect(
    v.capitalNames === undefined ||
      (isRecord(v.capitalNames) && Object.values(v.capitalNames).every(isStringList)),
    'capitalNames',
  );
  expect(isString(v.region) && v.region.length > 0, 'region');
  expect(isString(v.subregion), 'subregion');
  expect(typeof v.unMember === 'boolean', 'unMember');
  expect(typeof v.independent === 'boolean', 'independent');
  expect(typeof v.isCountry === 'boolean', 'isCountry');
  expect(typeof v.area === 'number' && v.area >= 0, 'area');
  expect(isLatLng(v.latlng), 'latlng');
  return problems;
}

/**
 * Checks that `data` is a valid countries.json array and returns it typed.
 * Throws with every problem listed, so a bad regeneration is easy to diagnose.
 */
export function parseCountries(data: unknown): Country[] {
  if (!Array.isArray(data)) throw new Error('countries.json: expected an array');

  const errors = data.flatMap((entry: unknown, i) => {
    const label = isRecord(entry) && isString(entry.id) ? entry.id : `#${i}`;
    return countryProblems(entry).map((p) => `${label}: ${p}`);
  });
  if (errors.length > 0) {
    throw new Error(`countries.json is invalid:\n  ${errors.join('\n  ')}`);
  }
  return data as Country[];
}

const worldError = (why: string) => new Error(`world.topo.json is invalid: ${why}`);

/**
 * Checks the parts of world.topo.json the app relies on (see `WorldTopology`) and
 * returns it typed. The arcs themselves are left to the TopoJSON library.
 */
export function parseWorld(data: unknown): WorldTopology {
  if (!isRecord(data) || data.type !== 'Topology') {
    throw worldError('expected a TopoJSON Topology');
  }
  if (!Array.isArray(data.arcs)) throw worldError('missing arcs');

  const world = isRecord(data.objects) ? data.objects.world : undefined;
  if (!isRecord(world) || world.type !== 'GeometryCollection' || !Array.isArray(world.geometries)) {
    throw worldError('expected objects.world to be a GeometryCollection');
  }

  const bad = world.geometries.flatMap((g: unknown, i) =>
    isRecord(g) && isString(g.id) && g.id.length > 0 && isString(g.type) ? [] : [`#${i}`],
  );
  if (bad.length > 0) {
    throw worldError(`geometries without a valid id or type: ${bad.join(', ')}`);
  }
  return data as unknown as WorldTopology;
}

const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

const isBox = (value: unknown): value is DegreeBox =>
  Array.isArray(value) &&
  value.length === 4 &&
  value.every(isNumber) &&
  value[0] <= value[2] &&
  value[1] <= value[3];

/** Checks detail/index.json (ADR 0042) and returns it typed. */
export function parseDetailIndex(data: unknown): DetailIndex {
  const files = isRecord(data) ? data.files : undefined;
  if (!Array.isArray(files)) throw new Error('detail/index.json is invalid: expected files');
  const bad = files.flatMap((entry: unknown, i) =>
    isRecord(entry) &&
    isString(entry.file) &&
    /^[\w-]+\.json$/.test(entry.file) &&
    isString(entry.id) &&
    Array.isArray(entry.boxes) &&
    entry.boxes.length > 0 &&
    entry.boxes.every(isBox) &&
    (entry.cell === undefined || isBox(entry.cell))
      ? []
      : [`#${i}`],
  );
  if (bad.length > 0) throw new Error(`detail/index.json is invalid: ${bad.join(', ')}`);
  return data as unknown as DetailIndex;
}

/** Checks a detail file against its entry in the index and returns it typed. */
export function parseDetail(data: unknown, entry: DetailEntry): DetailTopology {
  const error = (why: string) => new Error(`detail/${entry.file} is invalid: ${why}`);
  if (!isRecord(data) || data.type !== 'Topology' || !Array.isArray(data.arcs)) {
    throw error('expected a TopoJSON Topology');
  }
  const objects = isRecord(data.objects) ? data.objects : {};
  const land = objects.land;
  if (
    !isRecord(land) ||
    !Array.isArray(land.geometries) ||
    land.geometries.length !== 1 ||
    !isRecord(land.geometries[0]) ||
    land.geometries[0].id !== entry.id
  ) {
    throw error(`expected objects.land to be one geometry with id ${entry.id}`);
  }
  if (entry.cell && !isRecord(objects.coast)) throw error('a piece needs objects.coast');
  return data as unknown as DetailTopology;
}
