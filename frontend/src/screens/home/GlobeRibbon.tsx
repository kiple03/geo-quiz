import { Link, useLocation } from 'react-router';
import { useAuth } from '../../auth/authContext';
import { authLinkState } from '../../auth/returnTo';
import GlobeOnStand from '../../ui/GlobeOnStand';

/**
 * The red ribbon hanging from the region book (ADR 0058): to the player's globe, or logged out
 * to log in for one. None while the session loads or when the API can't be reached.
 */
function GlobeRibbon() {
  const { state } = useAuth();
  const location = useLocation();
  if (state.status === 'loading' || state.status === 'unavailable') return null;
  const player = state.status === 'user';
  return (
    <Link
      to={player ? '/me' : '/login'}
      state={player ? undefined : authLinkState(location)}
      className="book-ribbon"
      data-intro-with="region"
    >
      <GlobeOnStand className="book-ribbon-globe" />
      {player ? 'See your globe' : 'Log in to start your globe'}
      {player && <span aria-hidden="true">→</span>}
    </Link>
  );
}

export default GlobeRibbon;
