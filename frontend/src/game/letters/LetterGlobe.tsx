import { useId } from 'react';
import type { Letter } from '../../data/letters';
import { FADED } from './letterInks';
import './LetterGlobe.css';

const GRID = 'M50 6V94M6 50H94M12 28Q50 38 88 28M12 72Q50 62 88 72';

interface LetterGlobeProps {
  letter: Pick<Letter, 'letter' | 'index'>;
  /** Its land (`data/letters.ts`); only a collected letter has it. */
  land?: string;
  collected: boolean;
  /** Printed just now: it comes down on the paper. */
  pressed?: boolean;
}

/**
 * A letter of A to Z on a small globe (ADR 0077): pencilled until it is collected, then printed like
 * an old atlas's initial. Its land is an ornament, turned and overlapping, and names no country.
 */
function LetterGlobe({ letter, land, collected, pressed = false }: LetterGlobeProps) {
  const id = `letter-${useId().replace(/[^\w-]/g, '')}`;
  const [ground, engraving] = FADED[letter.index % FADED.length];
  // The tail of the Q needs room.
  const size = letter.letter === 'Q' ? 64 : 74;
  const initial = {
    className: 'letter-globe-initial',
    x: 50,
    y: 76 - (74 - size) * 0.7,
    fontSize: size,
    textAnchor: 'middle' as const,
  };
  const grid = (
    <g fill="none">
      <circle cx="50" cy="50" r="44" />
      <ellipse cx="50" cy="50" rx="16" ry="44" />
      <ellipse cx="50" cy="50" rx="33" ry="44" />
      <path d={GRID} />
    </g>
  );
  return (
    <svg
      className={`letter-globe${pressed ? ' letter-globe--pressed' : ''}`}
      viewBox="0 0 100 100"
      // A box in the book isn't quite square, and the print fills it.
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      {collected ? (
        <>
          <clipPath id={id}>
            <circle cx="50" cy="50" r="44" />
          </clipPath>
          <rect width="100" height="100" fill={ground} />
          <circle cx="50" cy="50" r="44" fill={engraving} opacity=".3" />
          {land && (
            <g clipPath={`url(#${id})`}>
              <path d={land} transform="scale(.1)" fill={engraving} opacity=".8" />
            </g>
          )}
          <g className="letter-globe-cream" strokeWidth=".7" opacity=".6">
            {grid}
          </g>
          <rect className="letter-globe-cream" x="2.5" y="2.5" width="95" height="95" fill="none" />
          <text {...initial} className="letter-globe-initial letter-globe-print" stroke={engraving}>
            {letter.letter}
          </text>
        </>
      ) : (
        <>
          {/* Only the outside of the stroke: the font's own strokes overlap inside a letter. */}
          <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">
            <rect width="100" height="100" fill="#fff" />
            <text {...initial} fill="#000">
              {letter.letter}
            </text>
          </mask>
          <circle className="letter-globe-sea" cx="50" cy="50" r="44" />
          <g className="letter-globe-grid">{grid}</g>
          <text {...initial} className="letter-globe-initial letter-globe-blank">
            {letter.letter}
          </text>
          <g mask={`url(#${id})`}>
            <text {...initial} className="letter-globe-initial letter-globe-pencil">
              {letter.letter}
            </text>
          </g>
        </>
      )}
    </svg>
  );
}

export default LetterGlobe;
