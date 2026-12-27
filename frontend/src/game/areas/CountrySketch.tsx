import type { AreaCountry } from '../../data/areas';
import { useSketches } from '../../data/areasData';
import './CountrySketch.css';

/**
 * The country on the start page of "States and counties" (ADR 0069), tinted, with its borders
 * drawn, where the other start pages have their globe. Decoration.
 */
function CountrySketch({ country }: { country: AreaCountry }) {
  const sketch = useSketches()?.[country];
  if (!sketch) return null;
  return (
    <svg
      className={`country-sketch country-sketch--${country}`}
      viewBox={`0 0 ${sketch.width} ${sketch.height}`}
      aria-hidden="true"
      focusable="false"
    >
      {sketch.places.map((d, i) => (
        <path key={i} d={d} />
      ))}
    </svg>
  );
}

export default CountrySketch;
