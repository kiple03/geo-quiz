import type { CSSProperties } from 'react';
import './ScaleBar.css';

/**
 * What one segment shows: a round's question (right, wrong, the current one, one still
 * to come) or a password's character (filled, empty).
 */
export type ScaleSegment = 'right' | 'wrong' | 'current' | 'upcoming' | 'filled' | 'empty';

interface ScaleBarProps {
  segments: readonly ScaleSegment[];
  /** Every segment solid green: e.g. a password that is long enough. */
  complete?: boolean;
  className?: string;
}

/**
 * A map's scale bar, used as a measure (ADR 0018): the round's progress, or how far a new
 * password is from long enough. Decoration only: what it shows is always also said in
 * text nearby ("Question 3 of 10", the password hint), so it is hidden from screen
 * readers.
 */
function ScaleBar({ segments, complete = false, className }: ScaleBarProps) {
  const classes = ['scale-bar', complete && 'scale-bar--complete', className].filter(Boolean);
  return (
    <ol className={classes.join(' ')} aria-hidden="true">
      {segments.map((kind, i) => (
        // `--i`: the segment's place, e.g. to fill them one after another (results).
        <li
          key={i}
          className={`scale-bar-segment scale-bar-segment--${kind}`}
          style={{ '--i': i } as CSSProperties}
        />
      ))}
    </ol>
  );
}

export default ScaleBar;
