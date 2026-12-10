import { geoGraticule, geoPath } from 'd3-geo';
import { useId, useMemo } from 'react';
import { flagUrl, requireDataset } from '../../data/load';
import { useGameData } from '../../data/gameDataContext';
import type { Country, WorldTopology } from '../../data/types';
import type { TilePicture as Picture } from '../../game/modes/tiles';
import { countryAlone, countryCloseUp, worldFeatures, type Box } from './atlasSketch';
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

interface CapitalPlate {
  /** The country, all its parts, and a faint graticule behind it. */
  country: string;
  graticule: string;
  capital: { at: [number, number]; name: string } | null;
}

/** Inside the picture, with room for the capital's mark round the point. */
const PLATE: Box = [
  [45, 6],
  [WIDTH - 45, HEIGHT - 6],
];

/** One country, hatched on a faint graticule, its capital starred and named (Capitals). */
function capitalPlate(
  world: WorldTopology,
  countries: readonly Country[],
  id: string,
): CapitalPlate {
  const projection = countryAlone(world, id, PLATE);
  const country = countries.find((c) => c.id === id);
  const shape = worldFeatures(world).find((f) => String(f.id) === id);
  if (!projection || !country || !shape) return { country: '', graticule: '', capital: null };
  const path = geoPath(projection.clipExtent(BEYOND));
  const position = country.capitalPositions[0];
  const at = position ? projection(position) : null;
  return {
    country: path(shape) ?? '',
    graticule: path(geoGraticule().step([5, 5])()) ?? '',
    capital: at ? { at, name: country.capitals[0] } : null,
  };
}

/** The map symbol for a capital: a five-pointed star in a ring. */
const STAR = (() => {
  const points: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 2.2 : 5.2;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    points.push(`${(r * Math.cos(a)).toFixed(2)},${(r * Math.sin(a)).toFixed(2)}`);
  }
  return `M${points.join('L')}Z`;
})();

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
  /** The region to picture (its slug; '' for the world; null pictures the world too). */
  choice: string | null;
}

/**
 * A home tile's small drawing for the chosen region (ADR 0024): a country hatched among
 * its neighbours with a pin dropping on it (Find the country), another country alone with
 * its capital starred and named (Capitals), three of its flags fanned like cards (Flags). The maps show once the world map has loaded. Decoration: the tile's
 * name says what the game is.
 */
function TilePicture({ picture, choice }: TilePictureProps) {
  const sample = tileSample(choice);
  const data = useGameData(picture.kind === 'flags' ? [] : ['world']);
  const ready = data.status === 'ready' ? data.data : null;
  const hatch = `tile-hatch-${useId().replace(/:/g, '')}`;

  const drawing = useMemo(() => {
    if (!ready) return null;
    if (picture.kind === 'map') return closeUp(requireDataset(ready, 'world'), sample.country);
    if (picture.kind === 'capital') {
      return capitalPlate(requireDataset(ready, 'world'), ready.countries, sample.capital);
    }
    return null;
  }, [ready, picture.kind, sample.country, sample.capital]);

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
      {drawing && 'graticule' in drawing && (
        <>
          <path className="tile-picture-graticule" d={drawing.graticule} />
          <path className="tile-picture-asked" d={drawing.country} fill={`url(#${hatch})`} />
          {drawing.capital && (
            <>
              <g
                className="tile-capital"
                transform={`translate(${drawing.capital.at[0]} ${drawing.capital.at[1]})`}
              >
                <g className="tile-capital-mark">
                  <circle className="tile-picture-ring" r="8.5" />
                  <path className="tile-picture-dot" d={STAR} />
                </g>
              </g>
              <text
                className="tile-picture-name"
                // Named on the side with more room, so it fits.
                x={drawing.capital.at[0] + (drawing.capital.at[0] > WIDTH / 2 ? -13 : 13)}
                y={drawing.capital.at[1] + 4.5}
                textAnchor={drawing.capital.at[0] > WIDTH / 2 ? 'end' : 'start'}
              >
                {drawing.capital.name}
              </text>
            </>
          )}
        </>
      )}
    </svg>
  );
}

export default TilePicture;
