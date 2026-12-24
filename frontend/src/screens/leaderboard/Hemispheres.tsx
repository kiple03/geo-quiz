import { geoAzimuthalEqualArea, geoGraticule, geoPath } from 'd3-geo';
import { useId, useMemo } from 'react';
import { useGameData } from '../../data/gameDataContext';
import { requireDataset } from '../../data/load';
import { globeShapes } from '../../game/start/globeDrawing';
import { findRegionByName } from '../../game/regions';
import './Hemispheres.css';

const R = 120;
/** Room round each for its rim. */
const RIM = R + 14;
/** What each half faces: the Americas, and the old world. */
const FACING = [-110, 70];
/** Lines along the coast, as on old charts: ink and paper, one over the other. */
const COAST_LINES = [13, 11.6, 8.6, 7.4, 5, 4];

const point = (degrees: number, r: number) => {
  const angle = (degrees * Math.PI) / 180;
  return `${(r * Math.cos(angle)).toFixed(1)} ${(r * Math.sin(angle)).toFixed(1)}`;
};
const DEGREE_BARS = Array.from({ length: 36 }, (_, i) => {
  const from = i * 10;
  return `M${point(from, R + 5)}A${R + 5} ${R + 5} 0 0 1 ${point(from + 5, R + 5)}`;
}).join('');

const grid = geoGraticule().step([15, 15])();

/**
 * The whole world as two small hemispheres in the regions' colours, beside the leaderboards'
 * title (ADR 0063). Empty until the map has loaded. Decoration: hidden from screen readers.
 */
function Hemispheres() {
  const clip = useId();
  const state = useGameData(['world']);
  const data = state.status === 'ready' ? state.data : null;
  const halves = useMemo(() => {
    const regionOf = new Map(data?.countries.map(({ id, region }) => [id, region]));
    // Without Antarctica: its shape is cut open, and would fill the whole disc.
    const shapes = data
      ? globeShapes(requireDataset(data, 'world')).filter(({ id }) => id !== 'ATA')
      : [];
    return FACING.map((lon) => {
      const path = geoPath(
        geoAzimuthalEqualArea()
          .rotate([-lon, 0])
          .clipAngle(90)
          .scale(R / Math.SQRT2)
          .translate([0, 0])
          .precision(0.3),
      ).digits(1);
      const byTint = new Map<string, string>();
      for (const shape of shapes) {
        const tint = findRegionByName(regionOf.get(String(shape.id)) ?? '')?.tint;
        const fill = tint ? `var(--tint-${tint})` : 'var(--color-sheet)';
        byTint.set(fill, (byTint.get(fill) ?? '') + (path(shape) ?? ''));
      }
      return { lon, byTint: [...byTint], grid: path(grid) ?? '' };
    });
  }, [data]);

  return (
    <svg
      className="hemispheres"
      viewBox={`0 0 ${RIM * 4 + 6} ${RIM * 2 + 4}`}
      aria-hidden="true"
      focusable="false"
    >
      <clipPath id={clip}>
        <circle r={R} />
      </clipPath>
      {halves.map(({ lon, byTint, grid: lines }, i) => {
        const land = byTint.map(([, d]) => d).join('');
        return (
          <g key={lon} transform={`translate(${RIM * (1 + 2 * i) + 1 + 4 * i} ${RIM + 2})`}>
            <circle className="hemisphere-rim" r={R + 12} />
            <path className="hemisphere-degrees" d={DEGREE_BARS} />
            <circle className="hemisphere-sea" r={R} />
            <g clipPath={`url(#${clip})`}>
              <path className="hemisphere-grid" d={lines} />
              {COAST_LINES.map((width, k) => (
                <path
                  key={width}
                  className={`hemisphere-coast${k % 2 ? ' hemisphere-coast--paper' : ''}`}
                  strokeWidth={width}
                  d={land}
                />
              ))}
              {byTint.map(([fill, d]) => (
                <path key={fill} className="hemisphere-land" style={{ fill }} d={d} />
              ))}
              <path className="hemisphere-equator" d={`M${-R} 0H${R}`} />
            </g>
            <circle className="hemisphere-edge" r={R} />
          </g>
        );
      })}
    </svg>
  );
}

export default Hemispheres;
