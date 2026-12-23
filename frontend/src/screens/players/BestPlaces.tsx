import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router';
import { focusInPlace } from '../../ui/focusInPlace';
import Glide from '../../ui/Glide';
import { ordinal } from '../format';
import './BestPlaces.css';
import type { PlaceLine } from './placeLines';

/** How many places show at first; one more than this is shown too, in the button's place. */
const SHOWN = 5;

/**
 * A player's best places on the leaderboards (ADR 0060), each leading to its board: five, and a
 * button that unfolds the rest. In two columns where there is room, read downwards.
 */
function BestPlaces({ lines }: { lines: readonly PlaceLine[] }) {
  const [all, setAll] = useState(false);
  const listRef = useRef<HTMLOListElement>(null);
  const folded = !all && lines.length > SHOWN + 1;
  const shown = folded ? lines.slice(0, SHOWN) : lines;

  // The button went: on to the first place it brought.
  useEffect(() => {
    if (all) focusInPlace(listRef.current?.querySelectorAll('a')[SHOWN] ?? null);
  }, [all]);

  if (lines.length === 0) return null;
  const rows = Math.ceil((shown.length + (folded ? 1 : 0)) / 2);
  return (
    <section className="best-places" aria-labelledby="best-places-heading">
      <h2 id="best-places-heading">Best places</h2>
      <Glide>
        <div className="best-places-grid" style={{ '--rows': rows } as CSSProperties}>
          <ol ref={listRef}>
            {shown.map((line) => (
              <li key={line.key}>
                <span className="best-places-rank figure">{ordinal(line.rank)}</span>
                <span className="best-places-board">
                  <Link to={line.to}>{line.title}</Link> <span className="note">{line.board}</span>
                </span>
                <span className="best-places-of">of {line.players}</span>
              </li>
            ))}
          </ol>
          {folded && (
            <button type="button" className="best-places-more" onClick={() => setAll(true)}>
              {lines.length - SHOWN} more places
            </button>
          )}
        </div>
      </Glide>
    </section>
  );
}

export default BestPlaces;
