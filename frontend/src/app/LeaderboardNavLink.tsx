import { NavLink, matchPath, useLocation } from 'react-router';
import { useAuth } from '../auth/authContext';
import { findGameMode, gameModes } from '../game/modes/registry';
import { leaderboardLink, roundConfigFromSearch } from '../game/settings';

/**
 * The header's link to the leaderboards (ADR 0014): the board of the game being played
 * or viewed (else the first game), answered the same way, on the chosen region if there
 * is one. Hidden while the session loads and when the API can't be reached, like the
 * account links.
 */
function LeaderboardNavLink() {
  const { state } = useAuth();
  const location = useLocation();
  if (state.status === 'loading' || state.status === 'unavailable') return null;

  const shown =
    matchPath('/games/:modeId', location.pathname) ??
    matchPath('/play/:modeId', location.pathname) ??
    matchPath('/leaderboard/:modeId', location.pathname);
  const mode = findGameMode(shown?.params.modeId) ?? gameModes[0];
  const { regions, answerMethod } = roundConfigFromSearch(
    mode.id,
    new URLSearchParams(location.search),
  );
  // Several regions are on no board: then the whole world's.
  const to =
    leaderboardLink(mode.id, answerMethod, regions) ?? leaderboardLink(mode.id, answerMethod, [])!;
  return (
    <nav aria-label="Main">
      {/* Underlined on any board: the link goes to the board being shown. */}
      <NavLink to={to} className="header-link">
        Leaderboard
      </NavLink>
    </nav>
  );
}

export default LeaderboardNavLink;
