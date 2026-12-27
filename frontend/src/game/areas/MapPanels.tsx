import type { ReactNode } from 'react';
import type { GameData } from '../../data/load';
import type { WorldTopology } from '../../data/types';
import './MapPanels.css';

interface MapPanelsProps {
  data: GameData;
  /** The game's own map. */
  world: WorldTopology;
  /** One map: `boxed` for Alaska and Hawaii, which show whole and don't zoom. */
  children: (world: WorldTopology, boxed: boolean) => ReactNode;
}

/**
 * A game's map, or its maps: the US has Alaska and Hawaii in boxes of their own (ADR 0069), under
 * the map on a phone and in its corner on a larger screen. The world is just the one map.
 */
function MapPanels({ data, world, children }: MapPanelsProps) {
  if (!data.areas) return children(world, false);
  return (
    <div className={`map-panels map-panels--${data.areas.country}`}>
      <div className="map-panels-sheet">
        <div className="map-panels-main">{children(world, false)}</div>
        {data.areas.maps.slice(1).map((box) => (
          <div key={box.plane} className="map-panels-box" data-plane={box.plane}>
            {children(box, true)}
          </div>
        ))}
      </div>
    </div>
  );
}

export default MapPanels;
