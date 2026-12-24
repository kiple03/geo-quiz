import { useAuth } from '../auth/authContext';
import { HillsIcon } from '../ui/headerIcons';
import HeaderPageLink from './HeaderPageLink';
import type { WayBack } from './wayBack';

/**
 * The header's link to the leaderboards: always their first page (ADR 0046), underlined on
 * it and on every board. Hidden while the session loads and when the API can't be reached,
 * like the account links.
 */
function LeaderboardNavLink({ back }: { back: WayBack | undefined }) {
  const { state } = useAuth();
  if (state.status === 'loading' || state.status === 'unavailable') return null;
  return (
    <HeaderPageLink to="/leaderboard" below="/leaderboard/*" back={back}>
      <HillsIcon className="header-icon" />
      Leaderboard
    </HeaderPageLink>
  );
}

export default LeaderboardNavLink;
