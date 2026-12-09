import { geoEqualEarth, geoGraticule, geoPath, type GeoProjection } from 'd3-geo';
import { useId, useMemo } from 'react';
import { flagUrl, requireDataset } from '../../data/load';
import { useGameData } from '../../data/gameDataContext';
import type { Country, WorldTopology } from '../../data/types';
import { findRegionBySlug } from '../../game/regions';
import type { TilePicture as Picture } from '../../game/modes/tiles';
import { countryCloseUp, worldFeatures, type Box } from './atlasSketch';
import { tileSample } from './tileSamples';

/** The dash-dot line atlases draw international borders with. */
const BORDER = '9 3 2 3';

const WIDTH = 240;
const HEIGHT = 120;
const VIEW: Box = [
  [4, 4],
  [WIDTH - 4, HEIGHT - 4],
];

const BEYOND: Box = [
  [-20, -20],
  [WIDTH + 20, HEIGHT + 20],
];

interface Drawing {
  shapes: { id: string; d: string }[];
  pin: [number, number] | null;
}

/** A country among its neighbours (Find the country), its pin where its name would go. */
function closeUp(world: WorldTopology, id: string): Drawing {
  const view = countryCloseUp(world, id, VIEW);
  if (!view) return { shapes: [], pin: null };
  const path = geoPath(
    // Cut a little outside the picture, so the cut edges of the shapes never show.
    view.projection.clipExtent(BEYOND),
  );
  const shapes = worldFeatures(world).flatMap((f) => {
    const d = path(f);
    return d ? [{ id: String(f.id), d }] : [];
  });
  return { shapes, pin: view.projection(view.centre) };
}

interface Capitals {
  graticule: string;
  dots: [number, number][];
  sample: { at: [number, number]; name: string } | null;
}

/** The region's capitals on a bare graticule, no land, one ringed and named (Capitals). */
function capitals(countries: readonly Country[], choice: string | null, id: string): Capitals {
  const region = choice ? findRegionBySlug(choice) : undefined;
  const projection: GeoProjection = region
    ? geoEqualEarth()
        .rotate([-region.centre[0], 0])
        .fitExtent(
          [
            [10, 10],
            [WIDTH - 10, HEIGHT - 10],
          ],
          geoGraticule().extent(region.frame).outline(),
        )
    : geoEqualEarth().fitExtent(VIEW, { type: 'Sphere' });
  const inView = (p: [number, number] | null): p is [number, number] =>
    p !== null && p[0] > 2 && p[0] < WIDTH - 2 && p[1] > 2 && p[1] < HEIGHT - 2;
  const dots = countries
    .filter((c) => !region || c.region === region.name)
    .flatMap((c) => c.capitalPositions.slice(0, 1).map((p) => projection(p)))
    .filter(inView);
  const country = countries.find((c) => c.id === id);
  const at = country?.capitalPositions[0] && projection(country.capitalPositions[0]);
  const graticule =
    geoPath(projection.clipExtent(BEYOND))(
      geoGraticule()
        .step(region ? [10, 10] : [30, 30])
        .extent(
          region?.frame ?? [
            [-180, -80],
            [180, 80],
          ],
        )(),
    ) ?? '';
  return {
    graticule,
    dots,
    sample: at && country ? { at, name: country.capitals[0] } : null,
  };
}

function Pin({ at }: { at: [number, number] }) {
  return (
    <g transform={`translate(${at[0]} ${at[1]})`}>
      <g className="tile-pin">
        <path d="M0 0c-6-8-9-12-9-17a9 9 0 0 1 18 0c0 5-3 9-9 17z" />
        <circle cy="-17" r="3.4" />
      </g>
    </g>
  );
}

interface TilePictureProps {
  picture: Picture;
  /** The region chosen on the home page (its slug; '' for the world; null for several). */
  choice: string | null;
}

/**
 * A home tile's small drawing for the chosen region (ADR 0024): a country hatched among
 * its neighbours with a pin dropping on it (Find the country), the region's capitals as
 * marks on a bare graticule with one named (Capitals), three of its flags fanned like
 * cards (Flags). The maps show once the world map has loaded. Decoration: the tile's
 * name says what the game is.
 */
function TilePicture({ picture, choice }: TilePictureProps) {
  const sample = tileSample(choice);
  const data = useGameData(picture.kind === 'map' ? ['world'] : []);
  const ready = data.status === 'ready' ? data.data : null;
  const hatch = `tile-hatch-${useId().replace(/:/g, '')}`;

  const drawing = useMemo(() => {
    if (!ready) return null;
    if (picture.kind === 'map') return closeUp(requireDataset(ready, 'world'), sample.country);
    if (picture.kind === 'capital') return capitals(ready.countries, choice, sample.country);
    return null;
  }, [ready, picture.kind, sample.country, choice]);

  if (picture.kind === 'flags') {
    return (
      <span className="tile-picture tile-flags" aria-hidden="true">
        {sample.flags.map((id) => (
          <img key={id} src={flagUrl(id)} alt="" />
        ))}
      </span>
    );
  }

  return (
    <svg
      className="tile-picture"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <pattern
          id={hatch}
          width="5"
          height="5"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-41)"
        >
          <rect className="tile-hatch-ground" width="5" height="5" />
          <line className="tile-hatch-line" x1="0" y1="0" x2="0" y2="5" />
        </pattern>
      </defs>
      {drawing && 'shapes' in drawing && (
        <>
          {drawing.shapes.map(({ id, d }) =>
            id === sample.country ? (
              <path key={id} className="tile-picture-asked" d={d} fill={`url(#${hatch})`} />
            ) : (
              <path key={id} className="tile-picture-border" d={d} strokeDasharray={BORDER} />
            ),
          )}
          {drawing.pin && <Pin at={drawing.pin} />}
        </>
      )}
      {drawing && 'dots' in drawing && (
        <>
          <path className="tile-picture-graticule" d={drawing.graticule} />
          {drawing.dots.map(([x, y], i) => (
            <circle key={i} className="tile-picture-dot" cx={x} cy={y} r="1.6" />
          ))}
          {drawing.sample && (
            <>
              <circle
                className="tile-picture-ring"
                cx={drawing.sample.at[0]}
                cy={drawing.sample.at[1]}
                r="6"
              />
              <circle
                className="tile-picture-dot"
                cx={drawing.sample.at[0]}
                cy={drawing.sample.at[1]}
                r="2.6"
              />
              <text
                className="tile-picture-name"
                // Named to the left of a capital near the right edge, so it fits.
                x={drawing.sample.at[0] + (drawing.sample.at[0] > WIDTH * 0.6 ? -9 : 9)}
                y={drawing.sample.at[1] - 6}
                textAnchor={drawing.sample.at[0] > WIDTH * 0.6 ? 'end' : 'start'}
              >
                {drawing.sample.name}
              </text>
            </>
          )}
        </>
      )}
    </svg>
  );
}

export default TilePicture;
