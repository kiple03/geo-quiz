import { GLOBE_GAMES } from '../../data/progress';
import type { Country } from '../../data/types';
import { countStates, GAME_LABELS, globeCountries } from '../progress/states';
import { useMyProgress } from '../progress/useMyProgress';

interface BookCountsProps {
  countries: readonly Country[] | null;
  /** The chosen regions; empty for the whole world. */
  regions: readonly string[];
}

/**
 * What the player has discovered in the chosen region (ADR 0057), under the region book's
 * globe: "36 countries 24 capitals 31 flags, discovered of 46". Nothing when logged out or if
 * it can't be had; its room is kept while it loads.
 */
function BookCounts({ countries, regions }: BookCountsProps) {
  const { mine } = useMyProgress();
  if (mine.status === 'none' || mine.status === 'error') return null;
  const own = countries && globeCountries(countries, regions);
  return (
    <p className="book-counts">
      {mine.status === 'ready' && own ? (
        <>
          {GLOBE_GAMES.map((game) => (
            <span key={game}>
              <b className="figure">{countStates(mine.progress[game], own).discovered}</b>{' '}
              {GAME_LABELS[game].toLowerCase()}{' '}
            </span>
          ))}
          <span className="book-counts-of note">discovered of {own.length}</span>
        </>
      ) : (
        '\u00a0'
      )}
    </p>
  );
}

export default BookCounts;
