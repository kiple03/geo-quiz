import { useMemo } from 'react';
import { useGameData } from '../../../data/gameDataContext';
import { requireDataset } from '../../../data/load';
import {
  RADIUS,
  SIZE,
  globeShapes,
  graticulePath,
  landPath,
  type Centre,
} from '../../../game/start/globeDrawing';
import Engraved from './Engraved';
import { BASE, PLACE_SIZE, PLACE_X, f, type Place } from './layout';

/** What each globe faces: Africa, the Americas, Asia and Australia. */
const FACING: readonly Centre[] = [
  [15, 22],
  [-82, 12],
  [118, -2],
];

/** Find the country: a globe on its stand. */
export default function Globe({ place }: { place: Place }) {
  const state = useGameData(['world']);
  const world = state.status === 'ready' ? requireDataset(state.data, 'world') : null;
  const land = useMemo(
    () => (world ? landPath(globeShapes(world), FACING[place]) : ''),
    [world, place],
  );
  const grid = useMemo(() => graticulePath(FACING[place]), [place]);

  const r = 45 * PLACE_SIZE[place] + 3;
  const cy = BASE - 134 * PLACE_SIZE[place] + r + 7;
  const stand = BASE - cy - r - 5;
  const foot = r * 0.42;
  const shade = Array.from({ length: 17 }, (_, i) => {
    const t = -0.9 + i * 0.112;
    const edge = Math.sqrt(1 - t * t) * r;
    return `M${f(edge * 0.62 + r * 0.12)} ${f(t * r)}L${f(edge)} ${f(t * r)}`;
  });
  return (
    <g transform={`translate(${PLACE_X[place]} 0)`}>
      <Engraved
        d={
          `M-4 ${f(cy + r + 3)}h8l-1.5 ${f(stand * 0.2)}q${f(r * 0.2)} ${f(stand * 0.18)} 0 ${f(stand * 0.4)}` +
          `l3 ${f(stand * 0.14)}q${f(r * 0.36)} 2 ${f(foot)} ${f(stand * 0.27)}H${f(-foot - 5)}` +
          `q${f(r * 0.06)} ${f(-stand * 0.27)} ${f(foot)} ${f(-stand * 0.27)}l3 ${f(-stand * 0.14)}` +
          `q${f(-r * 0.2)} ${f(-stand * 0.2)} 0 ${f(-stand * 0.4)}z`
        }
        x={-foot}
        y={cy + r}
        width={foot * 2}
        height={stand + 10}
      />
      <g transform={`translate(0 ${f(cy)})`}>
        <g transform="rotate(23)">
          {['scene-ring-edge', 'scene-ring'].map((className) => (
            <path
              key={className}
              className={className}
              d={`M0 ${f(-r - 6)}A${f(r + 5)} ${f(r + 5)} 0 0 1 0 ${f(r + 6)}`}
            />
          ))}
          <path className="scene-outline" d={`M0 ${f(-r - 7)}v7M0 ${f(r)}v7`} />
        </g>
        <circle r={r} className="scene-pale" />
        <g transform={`scale(${r / RADIUS}) translate(${-SIZE / 2} ${-SIZE / 2})`}>
          <path className="scene-grid" d={grid} />
          <path className="scene-land" d={land} />
        </g>
        <path className="scene-stroke" d={shade.join('')} />
        <circle r={r} className="scene-outline" />
      </g>
    </g>
  );
}
