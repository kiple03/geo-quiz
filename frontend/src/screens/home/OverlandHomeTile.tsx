import { geoConicConformal, geoGraticule, geoPath } from 'd3-geo';
import { useId, useMemo } from 'react';
import { Link } from 'react-router';
import { useGameData } from '../../data/gameDataContext';
import { requireDataset, type GameData } from '../../data/load';
import { topJourney } from '../../data/overlandResults';
import { gameOf } from '../../game/games';
import { countOf } from '../../game/overland/journey';
import { preloadOverlandScreens } from '../../game/overland/loadOverlandScreens';
import {
  countriesText,
  extraText,
  LENGTH_LABELS,
  OVERLAND_ID,
  OVERLAND_TITLE,
  overlandSearchFor,
} from '../../game/overland/overlandGames';
import { useOverlandBests } from '../../game/overland/useOverlandBests';
import { useWaitingJourney } from '../../game/overland/useWaitingJourney';
import RoughBorder from '../../ui/RoughBorder';
import type { HomeTileProps } from '../gameParts';
import { worldFeatures } from './atlasSketch';

/** Spain to Lithuania, with room for the flag at its end. */
const ROUTE = ['ESP', 'FRA', 'DEU', 'POL', 'LTU'];
const WIDTH = 240;
const HEIGHT = 120;

/** The route's countries, the grid round them, and the capitals the line goes by. */
function drawing(data: GameData) {
  const projection = geoConicConformal()
    .parallels([40, 54])
    .rotate([-8.5, 0])
    .center([0, 47.2])
    .scale(400)
    .translate([WIDTH / 2, HEIGHT / 2])
    // Outside the picture, so the cut edges never show.
    .clipExtent([
      [-30, -30],
      [WIDTH + 30, HEIGHT + 30],
    ]);
  const path = geoPath(projection).digits(1);
  const shapes = worldFeatures(requireDataset(data, 'world'));
  return {
    grid: path(geoGraticule().step([5, 5])()) ?? '',
    land: ROUTE.flatMap((id) => {
      const shape = shapes.find((feature) => feature.id === id);
      return (shape && path(shape)) ?? [];
    }),
    stops: ROUTE.flatMap((id) => {
      const capital = data.countriesById.get(id)?.capitalPositions[0];
      return capital ? [projection(capital)!] : [];
    }),
  };
}

/** The countries of a route and the line over them (ADR 0080). Decoration. */
function Picture() {
  const state = useGameData(['world']);
  const data = state.status === 'ready' ? state.data : null;
  const drawn = useMemo(() => data && drawing(data), [data]);
  const hatchId = useId();
  if (!drawn)
    return <svg className="tile-picture" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-hidden />;
  const { grid, land, stops } = drawn;
  const line = `M${stops.map((at) => at.join(' ')).join('L')}`;
  return (
    <svg
      className="tile-picture"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <pattern
          id={hatchId}
          width="5"
          height="5"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-41)"
        >
          <rect className="tile-hatch-ground" width="5" height="5" />
          <line className="tile-hatch-line" x1="0" y1="0" x2="0" y2="5" strokeOpacity="0.5" />
        </pattern>
      </defs>
      <path className="tile-picture-graticule" d={grid} />
      {land.map((d, i) => (
        <path key={i} className="tile-picture-asked" d={d} fill={`url(#${hatchId})`} />
      ))}
      {stops.length > 1 && (
        <g className="tile-route">
          <path className="tile-route-edge" d={line} />
          <path className="tile-route-ink" d={line} />
          {stops.slice(1, -1).map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r="3" />
          ))}
          <g transform={`translate(${stops[0].join(' ')})`}>
            <circle className="tile-route-start" r="5.3" />
            <circle r="2" stroke="none" />
          </g>
          <g transform={`translate(${stops[stops.length - 1].join(' ')})`}>
            <path className="tile-route-pole" d="M0 0V-21" />
            <path className="tile-route-flag" d="M0 -21L15 -16L0 -11.5Z" />
            <circle r="2.5" />
          </g>
        </g>
      )}
    </svg>
  );
}

/**
 * Overland's home tile (ADR 0080). It is about no region. A journey left unfinished is pinned to
 * it ("3 countries"), and the tile opens its length.
 */
function OverlandHomeTile({ seed }: HomeTileProps) {
  const { bests } = useOverlandBests();
  const best = topJourney(bests ?? []);
  const waiting = useWaitingJourney()?.round;
  return (
    <Link
      className={`home-tile tint-${gameOf('overland').tint}`}
      to={{
        pathname: `/games/${OVERLAND_ID}`,
        search: waiting ? overlandSearchFor(waiting.length) : '',
      }}
      onPointerEnter={preloadOverlandScreens}
      onFocus={preloadOverlandScreens}
    >
      <RoughBorder seed={seed} />
      <Picture />
      <span className="home-tile-name">{OVERLAND_TITLE}</span>
      {bests !== null && (
        <span className="home-tile-best note">
          {best
            ? `Best ${extraText(best.extra)}, ${LENGTH_LABELS[best.length].toLowerCase()}`
            : 'Not played yet'}
        </span>
      )}
      {waiting && (
        <span className="home-tile-pin figure">
          <span className="visually-hidden">Your journey is waiting with </span>
          {countriesText(countOf(waiting))}
        </span>
      )}
    </Link>
  );
}

export default OverlandHomeTile;
