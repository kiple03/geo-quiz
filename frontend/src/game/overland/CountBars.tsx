import { useMemo, type CSSProperties } from 'react';
import { drawSwatch, SWATCH_BOX } from '../../screens/home/keySwatch';
import { useRoughGenerator } from '../../ui/useRoughGenerator';

/** Blocks beside each other: more than the longest perfect route has, so that is one row. */
const ACROSS = 12;
/** More than this tells no more, and the number is beside them. */
const MOST = 5 * ACROSS;

interface CountBarsProps {
  count: number;
  /** How many a perfect route has. */
  best: number;
}

/**
 * The player's count over the best possible: a block for each country, hatched by hand as the
 * regions' swatches are, and red for each one too many. Decoration but for the words and numbers.
 */
function CountBars({ count, best }: CountBarsProps) {
  const isBest = count === best;
  return (
    <span
      className="overland-bars"
      style={{ '--across': Math.min(count, ACROSS) } as CSSProperties}
    >
      <span className="overland-bar-name">You</span>
      <Blocks n={count} seed={1} toneOf={(i) => (isBest ? 'best' : i < best ? 'mine' : 'extra')} />
      <span className={`overland-bar-count${isBest ? ' overland-bar-count--best' : ''}`}>
        {count}
      </span>
      <span className="overland-bar-name">Best possible</span>
      <Blocks n={best} seed={101} toneOf={() => 'best'} />
      <span className="overland-bar-count overland-bar-count--best">{best}</span>
    </span>
  );
}

interface BlocksProps {
  n: number;
  /** Keeps the drawing the same. */
  seed: number;
  toneOf: (index: number) => 'mine' | 'extra' | 'best';
}

function Blocks({ n, seed, toneOf }: BlocksProps) {
  const generator = useRoughGenerator();
  const shown = Math.min(n, MOST);
  const drawn = useMemo(
    () =>
      generator && Array.from({ length: shown }, (_, i) => drawSwatch(generator, seed + i, false)),
    [generator, shown, seed],
  );
  return (
    <span className="overland-blocks" aria-hidden="true">
      {Array.from({ length: shown }, (_, i) => (
        // Empty until Rough.js has loaded.
        <svg
          key={i}
          className={`overland-block overland-block--${toneOf(i)}`}
          viewBox={`0 0 ${SWATCH_BOX.width} ${SWATCH_BOX.height}`}
          focusable="false"
        >
          {drawn?.[i].map(({ d, kind }, k) => (
            <path key={k} className={`overland-block-${kind}`} d={d} />
          ))}
        </svg>
      ))}
    </span>
  );
}

export default CountBars;
