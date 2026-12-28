import { geoGraticule, geoOrthographic, geoPath } from 'd3-geo';
import { useId } from 'react';
import { merge } from 'topojson-client';
import type { GeometryCollection, MultiPolygon, Polygon, Topology } from 'topojson-specification';
import { useGameData } from '../../data/gameDataContext';
import { requireDataset } from '../../data/load';
import type { WorldTopology } from '../../data/types';
import { LETTERS_TITLE } from './letterGames';

const RADIUS = 488;
const path = geoPath(
  geoOrthographic().translate([500, 500]).scale(RADIUS).rotate([-14, -24]).precision(0.5),
).digits(1);
const grid = path(geoGraticule().step([15, 15])()) ?? '';

const drawn = new WeakMap<WorldTopology, string>();

/** All land as one, without borders, drawn once. */
function landOf(world: WorldTopology): string {
  let land = drawn.get(world);
  if (land === undefined) {
    const topology = world as unknown as Topology<{ world: GeometryCollection }>;
    const shapes = topology.objects.world.geometries.filter(
      (shape): shape is Polygon | MultiPolygon =>
        shape.type === 'Polygon' || shape.type === 'MultiPolygon',
    );
    land = path(merge(topology, shapes)) ?? '';
    drawn.set(world, land);
  }
  return land;
}

/** The title page's globe, with the game's name round it. It stands still. The heading says the name. */
function BookEmblem() {
  const state = useGameData(['world']);
  const arc = `${useId()}-arc`;
  return (
    <svg className="book-emblem" viewBox="0 0 1000 1000" aria-hidden="true" focusable="false">
      <circle className="book-emblem-sea" cx="500" cy="500" r={RADIUS} />
      <path className="book-emblem-grid" d={grid} />
      {state.status === 'ready' && (
        <path className="book-emblem-land" d={landOf(requireDataset(state.data, 'world'))} />
      )}
      <circle className="book-emblem-rim" cx="500" cy="500" r={RADIUS} />
      <circle className="book-emblem-rim" cx="500" cy="500" r="497" />
      <path id={arc} d="M-62 500A562 562 0 0 1 1062 500" fill="none" />
      <text className="book-emblem-name">
        <textPath href={`#${arc}`} startOffset="50%">
          {LETTERS_TITLE}
        </textPath>
      </text>
    </svg>
  );
}

export default BookEmblem;
