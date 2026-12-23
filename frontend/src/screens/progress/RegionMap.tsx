import { geoAzimuthalEqualArea, geoPath } from 'd3-geo';
import { useId, useMemo, type CSSProperties } from 'react';
import type { GlobeMap } from '../../data/progress';
import type { Country, WorldTopology } from '../../data/types';
import { globeShapes, type Centre } from '../../game/start/globeDrawing';
import type { Region } from '../../game/regions';
import type { GlobePlaces } from './globePlaces';
import PencilPattern from './PencilPattern';
import { globeCountries, stateOf } from './states';

const WIDTH = 104;
const HEIGHT = 84;
const MARGIN = 3;
const DOT = 2;

/**
 * What each small map shows, as places at its edges, and the place in its middle. Closer than
 * the regions' frames: Europe ends in the Urals (its map fades out there), the Americas leave
 * out the far north.
 */
const MAPS: Readonly<Record<string, { centre: Centre; edges: Centre[] }>> = {
  Africa: {
    centre: [18, 2],
    edges: [
      [-17, 15],
      [51, 11],
      [10, 37],
      [20, -35],
    ],
  },
  Americas: { centre: [-85, 12], edges: box([-125, -54], [-40, 66]) },
  Asia: { centre: [88, 26], edges: box([27, -9], [142, 52]) },
  Europe: { centre: [16, 54], edges: box([-20, 35], [48, 70]) },
  Oceania: { centre: [168, -16], edges: box([112, -46], [205, 16]) },
};

function box([west, south]: Centre, [east, north]: Centre): Centre[] {
  return [west, (west + east) / 2, east].flatMap((lon): Centre[] => [
    [lon, south],
    [lon, north],
  ]);
}

interface RegionMapProps {
  world: WorldTopology;
  countries: readonly Country[];
  region: Region;
  map: GlobeMap;
  places: GlobePlaces;
  shades: ReadonlyMap<string, number>;
}

/** A region's small map in the list: its countries as on the globe. Its text says the same. */
function RegionMap({ world, countries, region, map, places, shades }: RegionMapProps) {
  const id = useId();
  const shapes = useMemo(() => {
    const { centre, edges } = MAPS[region.name];
    const projection = geoAzimuthalEqualArea()
      .rotate([-centre[0], -centre[1]])
      .fitExtent(
        [
          [MARGIN, MARGIN],
          [WIDTH - MARGIN, HEIGHT - MARGIN],
        ],
        { type: 'MultiPoint', coordinates: edges },
      )
      .clipExtent([
        [0, 0],
        [WIDTH, HEIGHT],
      ]);
    const path = geoPath(projection).digits(1);
    const outlines = new Map(globeShapes(world).map((shape) => [String(shape.id), shape]));
    return globeCountries(countries, [region.name]).map((country) => {
      const shape = outlines.get(country.id);
      const place = places.places.get(country.id);
      const at = place?.small ? projection(place.at) : null;
      const inside =
        at && at[0] > DOT && at[1] > DOT && at[0] < WIDTH - DOT && at[1] < HEIGHT - DOT;
      return { id: country.id, d: (shape && path(shape)) ?? '', dot: inside ? at : null };
    });
  }, [world, countries, region, places]);

  return (
    <svg
      className={`region-map region-map--${region.slug}`}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      style={{ '--found-region': `var(--tint-${region.tint})` } as CSSProperties}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <PencilPattern id={id} />
      </defs>
      {/* The dots last, over their neighbours' land. */}
      {[...shapes.filter((s) => !s.dot), ...shapes.filter((s) => s.dot)].map(
        ({ id: country, d, dot }) => {
          const state = stateOf(map, country);
          const drawn = dot
            ? `${d}M${dot[0] - DOT},${dot[1]}a${DOT},${DOT} 0 1,0 ${2 * DOT},0a${DOT},${DOT} 0 1,0 ${-2 * DOT},0`
            : d;
          return (
            <g
              key={country}
              className={
                state === 'discovered'
                  ? `found-tint found-tint--${shades.get(country)}`
                  : `found-ground found-ground--${state}`
              }
            >
              <path className="found-shape" d={drawn} />
              {state === 'spotted' && <path d={drawn} fill={`url(#${id})`} />}
            </g>
          );
        },
      )}
    </svg>
  );
}

export default RegionMap;
