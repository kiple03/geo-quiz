import { NavLink } from 'react-router';
import { useAuth } from '../auth/authContext';

/**
 * The header's link to the leaderboards: always their first page (ADR 0046), underlined on
 * it and on every board. Hidden while the session loads and when the API can't be reached,
 * like the account links.
 */
function LeaderboardNavLink() {
  const { state } = useAuth();
  if (state.status === 'loading' || state.status === 'unavailable') return null;
  return (
    <NavLink to="/leaderboard" className="header-link">
      Leaderboard
    </NavLink>
  );
}

export default LeaderboardNavLink;
