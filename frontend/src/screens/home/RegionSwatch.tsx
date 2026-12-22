import { useMemo } from 'react';
import { useRoughGenerator } from '../../ui/useRoughGenerator';
import { REGION_OPTIONS } from '../regionChoice';
import { drawSwatch, SWATCH_BOX } from './keySwatch';
import './RegionSwatch.css';

interface RegionSwatchProps {
  /** The region option it stands for (a slug, or WORLD): each has a drawing of its own. */
  value: string;
  /** Filled when chosen, else hatched. */
  on: boolean;
}

/**
 * A region's hand-drawn swatch, the same in the region book (ADR 0028) and in the row of
 * regions (`game/RegionPicker`). Empty until Rough.js has loaded.
 */
function RegionSwatch({ value, on }: RegionSwatchProps) {
  const generator = useRoughGenerator();
  // Both drawn once: a choice only swaps them.
  const drawn = useMemo(() => {
    if (!generator) return null;
    const seed = REGION_OPTIONS.findIndex((option) => option.value === value) + 3;
    return {
      hatched: drawSwatch(generator, seed, false),
      filled: drawSwatch(generator, seed, true),
    };
  }, [generator, value]);
  return (
    <svg
      className="region-swatch"
      viewBox={`0 0 ${SWATCH_BOX.width} ${SWATCH_BOX.height}`}
      aria-hidden="true"
      focusable="false"
    >
      {(on ? drawn?.filled : drawn?.hatched)?.map(({ d, kind }, i) => (
        <path key={i} className={`region-swatch-${kind}`} d={d} />
      ))}
    </svg>
  );
}

export default RegionSwatch;
