import type { CSSProperties } from 'react';
import type { FoundState } from '../../data/progress';
import type { AtlasTint } from '../../game/regions';
import './progress.css';

/** A state's sample, as on the globe: a discovered country's in its region's colour. */
function StateSwatch({ state, tint = 'sage' }: { state: FoundState; tint?: AtlasTint }) {
  return (
    <span
      className={`found-swatch found-swatch--${state}`}
      style={{ '--found-region': `var(--globe-${tint})` } as CSSProperties}
      aria-hidden="true"
    />
  );
}

export default StateSwatch;
