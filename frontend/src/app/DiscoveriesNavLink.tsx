import { useAuth } from '../auth/authContext';
import GlobeOnStand from '../ui/GlobeOnStand';
import HeaderPageLink from './HeaderPageLink';
import type { WayBack } from './wayBack';

/**
 * The header's link to the player's globe (ADR 0058), marked on its Scores tab and the pages
 * below that too. Hidden while the session loads and
 * when the API can't be reached; logged out, the page says what an account gives.
 */
function DiscoveriesNavLink({ back }: { back: WayBack | undefined }) {
  const { state } = useAuth();
  if (state.status === 'loading' || state.status === 'unavailable') return null;
  return (
    <HeaderPageLink to="/me" tabs={['/me', '/scores']} below="/scores/*" back={back}>
      <GlobeOnStand className="header-icon" />
      Discoveries
    </HeaderPageLink>
  );
}

export default DiscoveriesNavLink;
