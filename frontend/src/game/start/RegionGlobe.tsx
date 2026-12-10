import { useMemo } from 'react';
import { geoOrthographic, geoPath } from 'd3-geo';
import { requireDataset } from '../../data/load';
import { useGameData } from '../../data/gameDataContext';
import { centreFor, drawGlobe, globeScene, RADIUS, SIZE, type GlobeScene } from './globeDrawing';
import './RegionGlobe.css';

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

interface RegionGlobeProps {
  /** The round's regions; empty for the whole world. */
  regions: readonly string[];
  /** Tint the regions' countries, or mark their capitals (the Capitals game). */
  marks: 'countries' | 'capitals';
}

/**
 * The start screen's faint globe in the sheet's corner (ADR 0018, Screens: "sheet and
 * globe"), facing the round's region and tinting its countries, or marking its capitals.
 * The outline shows at once; the land follows once the world map has loaded (it stays
 * cached for the round). Decoration: hidden from screen readers, since the start screen
 * names the region.
 */
function RegionGlobe({ regions, marks }: RegionGlobeProps) {
  const data = useGameData(['world']);
  const ready = data.status === 'ready' ? data.data : null;
  const regionsKey = regions.join(',');
  const frame = useMemo(() => {
    const names = regionsKey ? regionsKey.split(',') : [];
    // Before the land loads: the lines of latitude and longitude only.
    const scene = ready
      ? globeScene(requireDataset(ready, 'world'), ready.countries, names, marks)
      : NO_LAND;
    return drawGlobe(scene, centreFor(names));
  }, [ready, regionsKey, marks]);

  return (
    <svg
      className={`region-globe region-globe--${marks}`}
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      aria-hidden="true"
      focusable="false"
    >
      <path className="region-globe-sea" d={outline} />
      <path className="region-globe-graticule" d={frame.graticule} />
      <path className="region-globe-plain" d={frame.plain} />
      <path className="region-globe-tinted" d={frame.tinted} />
      <path className="region-globe-ring" d={frame.capitalRings} />
      <path className="region-globe-dot" d={frame.capitalDots} />
    </svg>
  );
}

export default RegionGlobe;
