import { geoGraticule, geoOrthographic, geoPath } from 'd3-geo';
import './CornerGlobe.css';

const SIZE = 1000;
const RADIUS = 480;

/**
 * Drawn once: the same globe on every game page, for every region and zoom, so it never
 * says anything about the map. Turned to show Europe, Africa and Asia's edge.
 */
const globe = (() => {
  const projection = geoOrthographic()
    .rotate([-20, -35])
    .scale(RADIUS)
    .translate([SIZE / 2, SIZE / 2]);
  const path = geoPath(projection);
  return {
    graticule: path(geoGraticule().step([10, 10])()) ?? '',
    outline: path({ type: 'Sphere' }) ?? '',
  };
})();

/**
 * The game pages' calm background (ADR 0018, Texture: "Game pages keep their background
 * calm"): a large, faint orthographic globe, lines of latitude and longitude and its
 * outline only, in the bottom-right corner of the card it is put in. The card needs
 * `position: relative` and clips it (`overflow: clip`). Decoration: hidden from screen
 * readers.
 */
function CornerGlobe() {
  return (
    <svg
      className="corner-globe"
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      aria-hidden="true"
      focusable="false"
    >
      <path className="corner-globe-graticule" d={globe.graticule} />
      <path className="corner-globe-outline" d={globe.outline} />
      <circle className="corner-globe-rim" cx={SIZE / 2} cy={SIZE / 2} r={RADIUS * 1.03} />
    </svg>
  );
}

export default CornerGlobe;
