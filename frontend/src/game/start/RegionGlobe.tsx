import { useEffect, useMemo, useRef } from 'react';
import { geoOrthographic, geoPath } from 'd3-geo';
import { requireDataset } from '../../data/load';
import { useGameData } from '../../data/gameDataContext';
import { motionEnabled } from '../../settings/motion';
import {
  centreFor,
  drawGlobe,
  globeScene,
  interpolateCentre,
  RADIUS,
  SIZE,
  type Centre,
  type GlobeFrame,
  type GlobeScene,
} from './globeDrawing';
import './RegionGlobe.css';

/** How long the globe takes to turn to a newly chosen region. */
const TURN_MS = 900;

const outline =
  geoPath(
    geoOrthographic()
      .scale(RADIUS)
      .translate([SIZE / 2, SIZE / 2]),
  )({ type: 'Sphere' }) ?? '';

const NO_LAND: GlobeScene = {
  tinted: { type: 'FeatureCollection', features: [] },
  plain: { type: 'FeatureCollection', features: [] },
  capitals: [],
};

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

interface RegionGlobeProps {
  /** The round's regions; empty for the whole world. */
  regions: readonly string[];
  /** Tint the regions' countries, or mark their capitals (the Capitals game). */
  marks: 'countries' | 'capitals';
}

/**
 * The start screen's faint globe in the sheet's corner (ADR 0018, Screens: "sheet and
 * globe"): it turns to the chosen region (when animations are on) and tints its
 * countries, or marks its capitals. The outline shows at once; the land follows once
 * the world map has loaded (it stays cached for the round). Decoration: hidden from
 * screen readers, since the chosen region is said by the chips.
 */
function RegionGlobe({ regions, marks }: RegionGlobeProps) {
  const data = useGameData(['world']);
  const ready = data.status === 'ready' ? data.data : null;
  const regionsKey = regions.join('\n');
  const scene = useMemo(
    () =>
      ready
        ? globeScene(
            requireDataset(ready, 'world'),
            ready.countries,
            regionsKey ? regionsKey.split('\n') : [],
            marks,
          )
        : null,
    [ready, regionsKey, marks],
  );
  const target = useMemo(() => centreFor(regionsKey ? regionsKey.split('\n') : []), [regionsKey]);

  // Where the globe faces now; kept between turns, so a turn cut short goes on from there.
  const facing = useRef<Centre>(target);
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const draw = (centre: Centre) => {
      facing.current = centre;
      // Before the land loads: the lines of latitude and longitude only.
      const frame = drawGlobe(scene ?? NO_LAND, centre);
      for (const key of Object.keys(frame) as (keyof GlobeFrame)[]) {
        svgRef.current?.querySelector(`[data-part="${key}"]`)?.setAttribute('d', frame[key]);
      }
    };
    const from = facing.current;
    const still = from[0] === target[0] && from[1] === target[1];
    if (still || !scene || !motionEnabled()) {
      draw(target);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / TURN_MS);
      draw(interpolateCentre(from, target, easeInOut(t)));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [scene, target]);

  return (
    <svg
      ref={svgRef}
      className={`region-globe region-globe--${marks}`}
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      aria-hidden="true"
      focusable="false"
    >
      <path className="region-globe-sea" d={outline} />
      <path className="region-globe-graticule" data-part="graticule" />
      <path className="region-globe-plain" data-part="plain" />
      <path className="region-globe-tinted" data-part="tinted" />
      <path className="region-globe-ring" data-part="capitalRings" />
      <path className="region-globe-dot" data-part="capitalDots" />
    </svg>
  );
}

export default RegionGlobe;
