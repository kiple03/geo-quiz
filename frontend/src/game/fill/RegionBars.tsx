import type { AtlasTint } from '../regions';

/** A region, or a part of one. */
export interface BarCount {
  name: string;
  label: string;
  tint?: AtlasTint;
  found: number;
  total: number;
}

/**
 * How many are found in each region, in the world game, or in each part of the region
 * (issue #138): a bar in the region's colour and "Africa 14 of 54". The only hint the game gives.
 */
function RegionBars({ counts, label = 'Found by region' }: { counts: BarCount[]; label?: string }) {
  return (
    <ul className="fill-regions" aria-label={label}>
      {counts.map(({ name, label: shown, tint, found, total }) => (
        <li key={name} className={`fill-region fill-region--${tint}`}>
          <span className="fill-region-name">{shown}</span>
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
