/**
 * The counties of Norway and the states of the US, for the game "States and counties" (ADR
 * 0069): one file per country with its places and its maps, and the small sketches of the
 * countries that the home and start pages show.
 */
import { geoArea, geoConicEqualArea, geoPath } from 'd3-geo';
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson';
import mapshaper from 'mapshaper';
import {
  AREA_TINTS,
  parseAreas,
  parseSketches,
  type Area,
  type AreaCountry,
  type AreaSketch,
} from '../frontend/src/data/areas.ts';
import { typedKey } from '../frontend/src/game/typing/typedKey.ts';
import { PLANES, type PlaneId } from '../frontend/src/map/planes.ts';

const NATURAL_EARTH_VERSION = 'v5.1.2';
/** Kartverket's counties since 2024 (CC BY 4.0), as GeoJSON; Natural Earth has the 19 old ones. */
const FYLKER_COMMIT = 'ae8782500090144c2b74d6bb2a89365a7ff2236d';

export const AREA_SOURCES = {
  fylker: {
    name: `fylker-L.${FYLKER_COMMIT.slice(0, 7)}.json`,
    url: `https://raw.githubusercontent.com/robhop/fylker-og-kommuner/${FYLKER_COMMIT}/Fylker-L.geojson`,
  },
  // Cut at the shores of the lakes, so the Great Lakes are water.
  states: {
    name: `ne_10m_admin_1_states_provinces_lakes.${NATURAL_EARTH_VERSION}.geojson`,
    url: `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/${NATURAL_EARTH_VERSION}/geojson/ne_10m_admin_1_states_provinces_lakes.geojson`,
  },
  land: {
    name: `ne_10m_admin_0_countries_lakes.${NATURAL_EARTH_VERSION}.geojson`,
    url: `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/${NATURAL_EARTH_VERSION}/geojson/ne_10m_admin_0_countries_lakes.geojson`,
  },
};

type Shape = Feature<Polygon | MultiPolygon | null, { id: string }>;
type Shapes = FeatureCollection<Polygon | MultiPolygon | null, { id: string }>;
type Source = FeatureCollection<Polygon | MultiPolygon, Record<string, unknown>>;

/** Washington, D.C.: drawn, never asked about. */
const NOT_ASKED = new Set(['US-DC']);
const HOW_MANY: Record<AreaCountry, number> = { no: 15, us: 50 };

/**
 * One map: its places, how fine it is, and the box of the land around it, in degrees: more than
 * a wide screen shows.
 */
interface MapSpec {
  plane: PlaneId;
  has: (id: string) => boolean;
  /** Metres between the points of its lines. */
  interval: number;
  around: readonly [number, number, number, number];
}
const ALASKA = 'US-AK';
const HAWAII = 'US-HI';
const MAPS: Record<AreaCountry, readonly MapSpec[]> = {
  no: [{ plane: 'no', has: () => true, interval: 900, around: [-25, 50, 62, 78] }],
  us: [
    {
      plane: 'us',
      has: (id) => id !== ALASKA && id !== HAWAII,
      interval: 1800,
      around: [-150, 8, -45, 64],
    },
    {
      plane: 'us/alaska',
      has: (id) => id === ALASKA,
      interval: 3500,
      around: [-180, 45, -110, 75],
    },
    { plane: 'us/hawaii', has: (id) => id === HAWAII, interval: 700, around: [-170, 12, -145, 28] },
  ],
};
/** Islets under this don't show at any zoom, km². */
const LEAST_ISLAND_KM2 = 2;
/**
 * The two sources draw the same border a little differently: the narrow gaps between them, each
 * at most this large, go to a neighbour, or water would show along Norway's border.
 */
const GAP_KM2 = 60;

function text(output: Record<string, string | Uint8Array>, name: string): string {
  const raw = output[name];
  if (raw === undefined) throw new Error(`mapshaper wrote no ${name}`);
  return typeof raw === 'string' ? raw : Buffer.from(raw).toString('utf8');
}

const collection = (features: Shape[]): Shapes => ({ type: 'FeatureCollection', features });

/** The rings as d3-geo reads them on the globe: an outer one goes clockwise. */
function wound(shapes: Shapes): Shapes {
  for (const { geometry } of shapes.features) {
    if (!geometry) continue;
    const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
    for (const polygon of polygons) {
      polygon.forEach((ring, i) => {
        const inside = geoArea({ type: 'Polygon', coordinates: [ring] }) > 2 * Math.PI;
        if (inside === (i === 0)) ring.reverse();
      });
    }
  }
  return shapes;
}

/** Kartverket's names of the counties; the other official ones (Sami, Kven) count too. */
function norwegianPlaces(source: Source): { places: Omit<Area, 'tint'>[]; shapes: Shape[] } {
  const places: Omit<Area, 'tint'>[] = [];
  const shapes = source.features.map(({ geometry, properties }): Shape => {
    const id = `NO-${properties.id}`;
    const name = String(properties.name);
    const otherNames = String(properties.fylkesnavn)
      .split(' - ')
      .map((other) => other.trim())
      .filter((other) => typedKey(other) !== typedKey(name));
    places.push({ id, name, ...(otherNames.length > 0 ? { otherNames } : {}) });
    return { type: 'Feature', properties: { id }, geometry };
  });
  return { places, shapes };
}

function americanPlaces(source: Source): { places: Omit<Area, 'tint'>[]; shapes: Shape[] } {
  const states = source.features.filter((f) => f.properties.adm0_a3 === 'USA');
  const shapes = states.map(({ geometry, properties }): Shape => ({
    type: 'Feature',
    properties: { id: String(properties.iso_3166_2) },
    geometry,
  }));
  const places = states
    .map(({ properties }) => ({
      id: String(properties.iso_3166_2),
      name: String(properties.name),
    }))
    .filter(({ id }) => !NOT_ASKED.has(id));
  return { places, shapes };
}

/** A tint for each place, none beside its own: four are enough. */
async function tintsOf(shapes: Shape[]): Promise<Map<string, number>> {
  const output = await mapshaper.applyCommands(
    '-i places.json -simplify 10% keep-shapes -classify non-adjacent save-as=tint ' +
      'colors=red,green,blue,yellow -o tints.json format=json',
    { 'places.json': collection(shapes) },
  );
  const rows = JSON.parse(text(output, 'tints.json')) as { id: string; tint: string }[];
  const colors = ['red', 'green', 'blue', 'yellow'];
  return new Map(rows.map(({ id, tint }) => [id, colors.indexOf(tint)]));
}

/** One map: its places and the land around it, from one topology, so their borders meet. */
async function mapOf(spec: MapSpec, places: Shape[], land: Source, own: string): Promise<object> {
  const mine = places.filter((f) => spec.has(f.properties.id));
  const around = land.features
    // Its own country only as far as other maps have it: Alaska, on the map of the rest.
    .filter((f) => f.properties.ADM0_A3 !== own)
    .map(({ geometry, properties }): Shape => ({
      type: 'Feature',
      properties: { id: String(properties.ADM0_A3) },
      geometry,
    }));
  const elsewhere = places
    .filter((f) => !spec.has(f.properties.id) && spec.plane !== 'us/hawaii')
    .map((f): Shape => ({ ...f, properties: { id: own } }));
  const output = await mapshaper.applyCommands(
    [
      '-i places.json around.json combine-files',
      `-clip target=around bbox=${spec.around.join(',')}`,
      '-merge-layers target=places,around force name=world',
      // Where two overlap the first has it: the places.
      `-clean gap-fill-area=${GAP_KM2}km2 overlap-rule=min-id`,
      '-dissolve2 id',
      `-simplify visvalingam weighted interval=${spec.interval} keep-shapes`,
      `-filter-islands min-area=${LEAST_ISLAND_KM2}km2`,
      '-o world.json format=topojson id-field=id quantization=200000',
    ].join(' '),
    { 'places.json': collection(mine), 'around.json': collection([...around, ...elsewhere]) },
  );
  const topology = JSON.parse(text(output, 'world.json'));
  for (const geometry of topology.objects.world.geometries) delete geometry.properties;
  topology.objects.world.geometries = topology.objects.world.geometries.filter(
    (g: { type: string | null }) => g.type !== null,
  );
  return { ...topology, plane: spec.plane };
}

/** A sketch's height, px, and how coarse its lines are, metres. */
const SKETCH_HEIGHT = 264;
const SKETCH_INTERVAL: Record<AreaCountry, number> = { no: 4000, us: 8000 };

/** A country's largest map as a small drawing of its places alone: the US without Alaska and Hawaii. */
async function sketchOf(country: AreaCountry, map: object, ids: Set<string>): Promise<AreaSketch> {
  const output = await mapshaper.applyCommands(
    `-i world.json -simplify visvalingam weighted interval=${SKETCH_INTERVAL[country]} keep-shapes ` +
      '-o small.json format=geojson id-field=id',
    { 'world.json': map },
  );
  const idOf = (f: Shape) => String(f.properties?.id ?? f.id);
  const places = wound(JSON.parse(text(output, 'small.json')) as Shapes)
    .features.filter((f) => ids.has(idOf(f)))
    .sort((a, b) => idOf(a).localeCompare(idOf(b), 'en'));
  const { parallels, meridian } = PLANES[country];
  const projection = geoConicEqualArea()
    .parallels([...parallels])
    .rotate([-meridian, 0])
    .fitHeight(SKETCH_HEIGHT, collection(places));
  const path = geoPath(projection).digits(1);
  return {
    width: Math.ceil(path.bounds(collection(places))[1][0]),
    height: SKETCH_HEIGHT,
    places: places.map((f) => path(f) ?? ''),
  };
}

/** The files of `frontend/public/data/areas/`. */
export async function buildAreas(
  download: <T>(name: string, url: string) => Promise<T>,
): Promise<Map<string, string>> {
  const { fylker, states, land } = AREA_SOURCES;
  const world = await download<Source>(land.name, land.url);
  const countries = {
    no: { own: 'NOR', ...norwegianPlaces(await download<Source>(fylker.name, fylker.url)) },
    us: { own: 'USA', ...americanPlaces(await download<Source>(states.name, states.url)) },
  };
  const files = new Map<string, string>();
  const sketches: Partial<Record<AreaCountry, AreaSketch>> = {};
  for (const country of ['no', 'us'] as const) {
    const { own, places, shapes } = countries[country];
    if (places.length !== HOW_MANY[country]) {
      throw new Error(`${country} has ${places.length} places, not ${HOW_MANY[country]}.`);
    }
    const tints = await tintsOf(shapes);
    const maps = await Promise.all(MAPS[country].map((spec) => mapOf(spec, shapes, world, own)));
    const areas = {
      country,
      places: places
        .map((place): Area => ({ ...place, tint: AREA_TINTS[tints.get(place.id)!] }))
        .sort((a, b) => a.id.localeCompare(b.id, 'en')),
      maps,
    };
    // The check the frontend makes too: throws if a place has no shape or two share a name.
    parseAreas(areas);
    files.set(`${country}.json`, `${JSON.stringify(areas)}\n`);
    sketches[country] = await sketchOf(country, maps[0], new Set(places.map(({ id }) => id)));
  }
  parseSketches(sketches);
  files.set('sketches.json', `${JSON.stringify(sketches)}\n`);
  return files;
}
