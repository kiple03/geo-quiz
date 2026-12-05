import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import './auth.css';
import { useAuth } from './authContext';
import { authLinkState } from './returnTo';

/**
 * The header's account links (ADR 0011): "Log in · Register", or the username (a link
 * to the account screen, ADR 0016), "My scores" and "Log out". Nothing while the session loads (no flicker) or when the API
 * can't be reached (the game works without it).
 */
export function AccountNav() {
  const { state, logout } = useAuth();
  const location = useLocation();
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutFailed, setLogoutFailed] = useState(false);
  // After logging out, the button is gone: focus goes to "Log in" instead of the page.
  const [focusLogin, setFocusLogin] = useState(false);
  const loginLink = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (focusLogin && loginLink.current) {
      loginLink.current.focus();
      setFocusLogin(false);
    }
  }, [focusLogin, state]);

  if (state.status === 'loading' || state.status === 'unavailable') return null;

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    setLogoutFailed(false);
    try {
      await logout();
      setFocusLogin(true);
    } catch {
      setLogoutFailed(true);
    } finally {
      setLoggingOut(false);
    }
  }

  const linkState = authLinkState(location);
  return (
    <nav className="account-nav" aria-label="Account">
      {/* A live region, always rendered so screen readers pick up the change. Not
          role="status": the game screens use that for their answer feedback. */}
      <span aria-live="polite" className="visually-hidden">
        {loggingOut ? 'Logging out…' : ''}
      </span>
      {state.status === 'user' ? (
        <>
          {/* Named from the visible text first, so voice control finds it. */}
          <Link
            to="/account"
            className="account-link"
            aria-label={`${state.user.username}, your account`}
          >
            {state.user.username}
          </Link>
          <span aria-hidden="true">·</span>
          <Link to="/scores" className="account-link">
            My scores
          </Link>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            className="account-link"
            onClick={handleLogout}
            aria-disabled={loggingOut ? true : undefined}
          >
            {loggingOut ? 'Logging out…' : 'Log out'}
          </button>
          {logoutFailed && (
            <span role="alert" className="account-error">
              Could not log out. Try again.
            </span>
          )}
        </>
      ) : (
        <>
          <Link ref={loginLink} to="/login" state={linkState} className="account-link">
            Log in
          </Link>
          <span aria-hidden="true">·</span>
          <Link to="/register" state={linkState} className="account-link">
            Register
          </Link>
        </>
      )}
    </nav>
  );
}
