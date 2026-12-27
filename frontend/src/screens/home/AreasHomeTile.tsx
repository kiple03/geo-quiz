import { useId } from 'react';
import { Link } from 'react-router';
import { useSketches } from '../../data/areasData';
import { AREAS_ID, AREAS_TITLE } from '../../game/areas/areaGames';
import RoughBorder from '../../ui/RoughBorder';

/** The picture's size, in the sketches' px, and the room between the two countries. */
const WIDTH = 720;
const HEIGHT = 280;
const GAP = 48;

/** "States and counties" on the home page (ADR 0069). */
function AreasHomeTile() {
  return (
    <Link className="home-tile home-tile--areas tint-sky" to={`/games/${AREAS_ID}`}>
      <RoughBorder seed={11} />
      <AreasPicture />
      <span className="home-tile-name">{AREAS_TITLE}</span>
    </Link>
  );
}

/** The US and Norway side by side, two of every three places hatched, like Fill the map's tile. */
function AreasPicture() {
  const sketches = useSketches();
  const hatch = `tile-hatch-${useId().replace(/:/g, '')}`;
  const left = sketches ? (WIDTH - sketches.us.width - GAP - sketches.no.width) / 2 : 0;
  return (
    <svg
      className="tile-picture tile-picture--areas"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <pattern
          id={hatch}
          width="5"
          height="5"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-41) scale(2)"
        >
          <rect className="tile-hatch-ground" width="5" height="5" />
          <line className="tile-hatch-line" x1="0" y1="0" x2="0" y2="5" />
        </pattern>
      </defs>
      {sketches &&
        (
          [
            [sketches.us, left],
            [sketches.no, left + sketches.us.width + GAP],
          ] as const
        ).map(([{ places, height }, x]) => (
          <g key={x} transform={`translate(${x} ${(HEIGHT - height) / 2})`}>
            {places.map((d, i) =>
              i % 3 === 2 ? (
                <path key={i} className="tile-picture-border" d={d} />
              ) : (
                <path key={i} className="tile-picture-asked" d={d} fill={`url(#${hatch})`} />
              ),
            )}
          </g>
        ))}
    </svg>
  );
}

export default AreasHomeTile;
