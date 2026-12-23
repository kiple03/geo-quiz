import { geoArea, geoCentroid, geoContains } from 'd3-geo';
import type { Feature, Position } from 'geojson';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import type { Country, WorldTopology } from '../../data/types';
import type { GlobeDot } from '../../game/globe/dots';
import type { Centre } from '../../game/start/globeDrawing';
import { isSmallCountry } from '../../map/smallCountries';
import { globeCountries } from './states';

const EARTH_KM = 6371;

/** A country's place on the globe, by its largest piece of land. */
export interface GlobePlace extends GlobeDot {
  region: string;
  /** Small enough to need a dot (ADR 0037). */
  small: boolean;
}

export interface GlobePlaces {
  /** By country id; no territories. */
  places: ReadonlyMap<string, GlobePlace>;
  /** The country whose land is at a place; undefined for sea, territories and the like. */
  countryAt: (at: Centre) => string | undefined;
}

const worked = new WeakMap<WorldTopology, GlobePlaces>();

/** Where every country is, worked out once. */
export function globePlaces(world: WorldTopology, countries: readonly Country[]): GlobePlaces {
  const known = worked.get(world);
  if (known) return known;
  const topology = world as unknown as Topology<{ world: GeometryCollection }>;
  const byId = new Map(globeCountries(countries).map((c) => [c.id, c]));
  const shapes = feature(topology, topology.objects.world).features.filter((f) =>
    byId.has(String(f.id)),
  );
  const places = new Map<string, GlobePlace>();
  for (const shape of shapes) {
    const id = String(shape.id);
    let largest = { area: 0, at: [0, 0] as Centre };
    for (const coordinates of polygonsOf(shape)) {
      const polygon = { type: 'Polygon' as const, coordinates };
      const area = geoArea(polygon);
      if (area > largest.area) largest = { area, at: geoCentroid(polygon) };
    }
    places.set(id, {
      id,
      region: byId.get(id)!.region,
      at: largest.at,
      breadth: Math.sqrt(largest.area),
      small: isSmallCountry({ mainKm2: largest.area * EARTH_KM ** 2 }),
    });
  }
  const found = {
    places,
    countryAt: (at: Centre) => {
      const shape = shapes.find((f) => geoContains(f, at));
      return shape && String(shape.id);
    },
  };
  worked.set(world, found);
  return found;
}

function polygonsOf({ geometry }: Feature): Position[][][] {
  if (geometry?.type === 'Polygon') return [geometry.coordinates];
  return geometry?.type === 'MultiPolygon' ? geometry.coordinates : [];
}
