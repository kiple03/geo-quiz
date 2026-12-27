import { Fragment, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import { useAuth } from '../../auth/authContext';
import { authLinkState } from '../../auth/returnTo';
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
 * Under the region book's globe, the way to the player's own globe (ADRs 0057, 0067): what they
 * have discovered in the chosen region, "36 countries 24 capitals 31 flags, discovered of 46 →",
 * or only the page's name if that can't be had. Logged out, a link to log in for a globe. Its
 * room is kept while it loads; nothing when the API can't be reached.
 */
function BookCounts({ countries, regions }: BookCountsProps) {
  const { state } = useAuth();
  const location = useLocation();
  const { mine } = useMyProgress();
  const own = countries && globeCountries(countries, regions);

  if (state.status === 'unavailable') return null;
  if (state.status === 'anonymous') {
    return (
      <Link to="/login" state={authLinkState(location)} className="book-counts">
        <WayOn>Start your globe</WayOn>
      </Link>
    );
  }
  if (mine.status === 'error') {
    return (
      <Link to="/me" className="book-counts">
        <WayOn>Your discoveries</WayOn>
      </Link>
    );
  }
  if (mine.status !== 'ready' || !own) return <p className="book-counts">{'\u00a0'}</p>;
  return (
    <Link to="/me" className="book-counts">
      <span className="visually-hidden">Your discoveries:</span>{' '}
      {GLOBE_GAMES.map((game) => (
        <Fragment key={game}>
          <span>
            <b className="figure">{countStates(mine.progress[game], own).discovered}</b>{' '}
            {GAME_LABELS[game].toLowerCase()}
          </span>{' '}
        </Fragment>
      ))}
      <WayOn>discovered of {own.length}</WayOn>
    </Link>
  );
}

const WayOn = ({ children }: { children: ReactNode }) => (
  <span className="book-counts-of note">
    <span>
      {children}
      <b aria-hidden="true"> →</b>
    </span>
  </span>
);

export default BookCounts;
