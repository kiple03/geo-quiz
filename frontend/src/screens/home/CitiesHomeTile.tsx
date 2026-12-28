import { geoAzimuthalEqualArea, geoCircle, geoPath } from 'd3-geo';
import { useMemo } from 'react';
import { Link } from 'react-router';
import type { LonLat } from '../../data/cities';
import { topCityBest } from '../../data/cityResults';
import { useGameData } from '../../data/gameDataContext';
import { requireDataset } from '../../data/load';
import type { WorldTopology } from '../../data/types';
import { CHOICE_LABELS, CITIES_ID, CITIES_TITLE, citySearchFor } from '../../game/cities/cityGames';
import { preloadCityScreens } from '../../game/cities/loadCityScreens';
import { useCityBests } from '../../game/cities/useCityBests';
import { useWaitingCities } from '../../game/cities/useWaitingCities';
import { gameOf } from '../../game/games';
import RoughBorder from '../../ui/RoughBorder';
import type { HomeTileProps } from '../gameParts';
import { worldFeatures } from './atlasSketch';

/** A well-known city by the sea, and a marker near it. */
interface Sample {
  name: string;
  at: LonLat;
  marker: LonLat;
}
const ROME: Sample = { name: 'Rome', at: [12.48, 41.9], marker: [10.9, 43.2] };
/** By a region's slug; Rome for Europe and the world. */
const SAMPLES: Readonly<Partial<Record<string, Sample>>> = {
  africa: { name: 'Cairo', at: [31.24, 30.04], marker: [32.9, 31.5] },
  asia: { name: 'Tokyo', at: [139.69, 35.69], marker: [138.1, 37] },
  americas: { name: 'Havana', at: [-82.37, 23.11], marker: [-81.2, 24.7] },
  oceania: { name: 'Sydney', at: [151.21, -33.87], marker: [149.6, -34.9] },
};

const WIDTH = 240;
const HEIGHT = 120;
/** Of the picture: px per radian, so that the marker's 300 km is a good part of it. */
const SCALE = 950;
const AREA_KM = 300;
const KM_PER_DEGREE = 111.2;

/** The coasts and borders round a city, the marker's area, and where both are. */
function drawing(world: WorldTopology, { at, marker }: Sample) {
  // The area is as high as the picture nearly, so its middle is in the middle.
  const [lon, lat] = [(at[0] + marker[0]) / 2, marker[1]];
  const projection = geoAzimuthalEqualArea()
    .rotate([-lon, -lat])
    .scale(SCALE)
    .translate([WIDTH / 2, HEIGHT / 2])
    // Outside the picture, also where the tile is taller than it, so the cut edges never show.
    .clipExtent([
      [-40, -40],
      [WIDTH + 40, HEIGHT + 40],
    ]);
  const path = geoPath(projection);
  return {
    land: worldFeatures(world).flatMap((shape) => path(shape) ?? []),
    area:
      path(
        geoCircle()
          .center(marker)
          .radius(AREA_KM / KM_PER_DEGREE)(),
      ) ?? '',
    city: projection(at)!,
    pin: projection(marker)!,
  };
}

/** The marker over a map, its area round it and the city inside (ADR 0078). Decoration. */
function Picture({ region }: { region: string }) {
  const sample = SAMPLES[region] ?? ROME;
  const data = useGameData(['world']);
  const world = data.status === 'ready' ? requireDataset(data.data, 'world') : null;
  const drawn = useMemo(() => world && drawing(world, sample), [world, sample]);
  return (
    <svg
      className="tile-picture"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      aria-hidden="true"
      focusable="false"
    >
      {drawn && (
        <>
          {drawn.land.map((d, i) => (
            <path key={i} className="tile-picture-border" d={d} />
          ))}
          <path className="tile-city-area" d={drawn.area} />
          <g transform={`translate(${drawn.pin.join(' ')})`}>
            <g className="tile-pin">
              <path d="M0 0c-2-7-8-10-8-16.5a8 8 0 0 1 16 0c0 6.5-6 9.5-8 16.5z" />
              <circle cy="-16.5" r="3" />
            </g>
          </g>
          <g transform={`translate(${drawn.city.join(' ')})`}>
            <circle className="tile-picture-ring" r="4.4" />
            <circle className="tile-picture-dot" r="1.7" />
            <text className="tile-picture-name" x="8" y="5">
              {sample.name}
            </text>
          </g>
        </>
      )}
    </svg>
  );
}

/**
 * Find the city's home tile (ADR 0078): it opens the start screen for the region chosen. A round
 * left in that region is pinned to it ("City 4 of 10"), and the tile opens its settings.
 */
function CitiesHomeTile({ seed, regions, pictured }: HomeTileProps) {
  const region = regions.length === 1 ? regions[0] : null;
  const { bests } = useCityBests();
  const best = bests && topCityBest(bests.filter((b) => b.region === region));
  const waiting = useWaitingCities()?.round;
  const pinned = waiting?.region === region ? waiting : undefined;
  return (
    <Link
      className={`home-tile tint-${gameOf('cities').tint}`}
      to={{
        pathname: `/games/${CITIES_ID}`,
        search: citySearchFor(pinned ?? { region, choice: 'easy' }),
      }}
      onPointerEnter={preloadCityScreens}
      onFocus={preloadCityScreens}
    >
      <RoughBorder seed={seed} />
      <Picture region={pictured} />
      <span className="home-tile-name">{CITIES_TITLE}</span>
      {bests !== null && (
        <span className="home-tile-best note">
          {best
            ? `Best ${best.found} of 10, ${CHOICE_LABELS[best.level].toLowerCase()}`
            : 'Not played here yet'}
        </span>
      )}
      {pinned && (
        <span className="home-tile-pin figure">
          <span className="visually-hidden">Your round is waiting at </span>
          City {pinned.index + 1} of {pinned.cities.length}
        </span>
      )}
    </Link>
  );
}

export default CitiesHomeTile;
