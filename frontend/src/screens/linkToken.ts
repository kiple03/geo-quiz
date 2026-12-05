import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';

/**
 * The token of a mail link (ADR 0017), from the fragment (`#token=...`): browsers never
 * send that to a server. Read once, then taken out of the address bar (and this history
 * entry), so it isn't left on screen, in the history or in a bookmark. Null if the link
 * had none, e.g. after a reload.
 */
export function useLinkToken(): string | null {
  const location = useLocation();
  const navigate = useNavigate();
  const [token] = useState(() => new URLSearchParams(location.hash.slice(1)).get('token'));
  const hasHash = location.hash !== '';
  useEffect(() => {
    if (hasHash) {
      void navigate(
        { pathname: location.pathname, search: location.search },
        { replace: true, state: location.state },
      );
    }
    // Only once, when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return token || null;
}
