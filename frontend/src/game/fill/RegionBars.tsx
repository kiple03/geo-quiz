import type { Region } from '../regions';

export interface RegionCount {
  region: Region;
  found: number;
  total: number;
}

/**
 * How many are found in each region, in the world game (ADR 0044): a bar in the region's
 * colour and "Africa 14 of 54". The only hint the game gives.
 */
function RegionBars({
  counts,
  label = 'Found by region',
}: {
  counts: RegionCount[];
  label?: string;
}) {
  return (
    <ul className="fill-regions" aria-label={label}>
      {counts.map(({ region, found, total }) => (
        <li key={region.name} className={`fill-region fill-region--${region.tint}`}>
          <span className="fill-region-name">{region.label}</span>
          <span className="fill-region-bar" aria-hidden="true">
            <span
              className="fill-region-fill"
              style={{ width: `${total ? (100 * found) / total : 0}%` }}
            />
          </span>
          <span className="fill-region-count figure">
            <strong>{found}</strong>
            <span className="fill-region-of">
              <span className="fill-count-wide"> of </span>
              <span className="fill-count-narrow" aria-hidden="true">
                /
              </span>
              {total}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export default RegionBars;
