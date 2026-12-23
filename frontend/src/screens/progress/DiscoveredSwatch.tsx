import type { AtlasTint } from '../../game/regions';
import './progress.css';

/** Five made-up countries that fill a 34 by 24 box, one in each region's colour. */
const LANDS: readonly (readonly [AtlasTint, string])[] = [
  ['rose', '0,0 13,0 11,6 14,11 8,14 0,12'],
  ['lilac', '13,0 25,0 23,7 18,10 14,11 11,6'],
  ['sky', '25,0 34,0 34,13 27,14 23,7'],
  ['amber', '18,10 23,7 27,14 34,13 34,24 20,24 21,17'],
  ['sage', '0,12 8,14 14,11 18,10 21,17 20,24 0,24'],
];

/**
 * The key's sample of a discovered country (ADR 0060): a piece of map in all the regions'
 * colours, as each country has its region's. The same on every globe.
 */
function DiscoveredSwatch() {
  return (
    <span className="found-swatch found-swatch--key" aria-hidden="true">
      <svg viewBox="0 0 34 24" preserveAspectRatio="none">
        {LANDS.map(([tint, points]) => (
          <polygon key={tint} points={points} style={{ fill: `var(--globe-${tint})` }} />
        ))}
      </svg>
    </span>
  );
}

export default DiscoveredSwatch;
