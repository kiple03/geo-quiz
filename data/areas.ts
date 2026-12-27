/**
 * The counties of Norway and the states of the US, for the game "States and counties" (ADR
 * 0069): one file per country with its places and its maps, and the small folded maps that the
 * home and start pages show.
 */
import { geoArea, geoConicEqualArea, geoGraticule, geoPath, type GeoProjection } from 'd3-geo';
import type { Feature, FeatureCollection, MultiPoint, MultiPolygon, Polygon } from 'geojson';
import mapshaper from 'mapshaper';
import {
  AREA_TINTS,
  parseAreas,
  parseFoldedMaps,
  type Area,
  type AreaCountry,
  type FoldedMap,
  type FoldedPart,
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
  const shapes = states.map(
    ({ geometry, properties }): Shape => ({
      type: 'Feature',
      properties: { id: String(properties.iso_3166_2) },
      geometry,
    }),
  );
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
    .map(
      ({ geometry, properties }): Shape => ({
        type: 'Feature',
        properties: { id: String(properties.ADM0_A3) },
        geometry,
      }),
    );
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

/** The projection of a map in px, fitted to its places, in the middle of a box. */
function projectionIn(plane: PlaneId, shapes: Shapes, box: readonly number[], pad: number) {
  const [x, y, width, height] = box;
  const spec = PLANES[plane];
  const projection: GeoProjection = geoConicEqualArea()
    .parallels([...spec.parallels])
    .rotate([-spec.meridian, 0]);
  let fit: Shapes | MultiPoint = shapes;
  if ('fit' in spec) {
    const [west, south, east, north] = spec.fit;
    fit = {
      type: 'MultiPoint',
      coordinates: [
        [west, north],
        [east, south],
      ],
    };
  }
  return projection
    .fitExtent(
      [
        [x + pad, y + pad],
        [x + width - pad, y + height - pad],
      ],
      fit,
    )
    .clipExtent([
      [x - 2, y - 2],
      [x + width + 2, y + height + 2],
    ]);
}

/** Room between a folded map's edge and its picture, px. */
const PAPER = 7;
/**
 * The folded maps: their size in px, and where each map lies in it, as shares of the picture
 * (Alaska and Hawaii in boxes below).
 */
const FOLDED = {
  no: { width: 172, height: 212, interval: 4000, parts: [[0, 0, 1, 1]] },
  us: {
    width: 306,
    height: 212,
    interval: 8000,
    parts: [
      [0, 0, 1, 0.67],
      [0, 0.67, 0.56, 0.33],
      [0.56, 0.67, 0.44, 0.33],
    ],
  },
} as const;

/** A folded map as a drawing: the same maps, coarser, in px. */
async function foldedMap(
  country: AreaCountry,
  maps: readonly object[],
  tints: ReadonlyMap<string, number>,
): Promise<FoldedMap> {
  const { width, height, interval, parts } = FOLDED[country];
  const [w, h] = [width - 2 * PAPER, height - 2 * PAPER];
  const drawn = await Promise.all(
    MAPS[country].map(async ({ plane }, i): Promise<FoldedPart> => {
      const output = await mapshaper.applyCommands(
        `-i world.json -simplify visvalingam weighted interval=${plane === 'us/hawaii' ? 1500 : interval} keep-shapes -o small.json format=geojson id-field=id`,
        { 'world.json': maps[i] },
      );
      const small = wound(JSON.parse(text(output, 'small.json')) as Shapes).features;
      const idOf = (f: Shape) => String(f.properties?.id ?? f.id);
      const mine = small.filter((f) => tints.has(idOf(f)));
      const box = parts[i].map((share, n) => Math.round(share * (n % 2 ? h : w) * 10) / 10);
      const projection = projectionIn(plane, collection(mine), box, i === 0 ? 6 : 4);
      const path = geoPath(projection).digits(1);
      const { grid } = PLANES[plane];
      return {
        box: box as FoldedPart['box'],
        areas: mine.map((f) => ({ d: path(f) ?? '', tint: tints.get(idOf(f))! })),
        land: path(collection(small.filter((f) => !tints.has(idOf(f))))) ?? '',
        grid:
          path(
            geoGraticule()
              .step([...grid])
              .extent([
                [-180, -10],
                [180, 89],
              ])(),
          ) ?? '',
      };
    }),
  );
  return { width, height, parts: drawn };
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
  const folded: Partial<Record<AreaCountry, FoldedMap>> = {};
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
    folded[country] = await foldedMap(country, maps, tints);
  }
  parseFoldedMaps(folded);
  files.set('folded.json', `${JSON.stringify(folded)}\n`);
  return files;
}
