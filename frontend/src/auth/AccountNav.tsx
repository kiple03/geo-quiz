import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type MouseEvent,
} from 'react';
import { NavLink, matchPath, useLocation } from 'react-router';
import { IslandMark } from '../ui/Island';
import { AccountIcon, LogOutIcon, ProfileIcon, UnknownIslandIcon } from '../ui/headerIcons';
import { isPlainClick } from '../ui/isPlainClick';
import { useAuth } from './authContext';
import { authLinkState } from './returnTo';

/**
 * Swallows the click that ends this pointer gesture on the page, so the click that closes
 * the menu doesn't also act there (e.g. answer a question on the map). Only that gesture's:
 * a browser sends the click in the same task as the pointerup, so the swallower goes right
 * after the pointerup, or at a pointercancel (a touch that became a scroll). A drag ends
 * with no click, and a later click (e.g. Enter on a button) must still work.
 */
function swallowNextClick() {
  const swallow = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
    stop();
  };
  const stopSoon = () => setTimeout(stop, 0);
  const stop = () => {
    document.removeEventListener('click', swallow, true);
    document.removeEventListener('pointerup', stopSoon, true);
    document.removeEventListener('pointercancel', stop, true);
    document.removeEventListener('pointerdown', stop, true);
  };
  document.addEventListener('click', swallow, true);
  document.addEventListener('pointerup', stopSoon, true);
  document.addEventListener('pointercancel', stop, true);
  // A release outside the window sends no pointerup: the next gesture ends it then.
  // (Added while this pointerdown is in its bubble phase, so it doesn't see this one.)
  document.addEventListener('pointerdown', stop, true);
}

/**
 * The header's account links (ADR 0011, ADR 0018 Components). Logged out: "Log in" and
 * an outlined "Register"; up to 900px wide "Log in" alone, with an unknown island as its
 * icon (ADR 0061; its page leads to Register). Logged in: the player's name, with their island as its mark, opens
 * a menu (Account, Log out, and Statistics for the admin) that unfolds like a folded map. It is a
 * disclosure (a button and a list of links), not an ARIA menu: Tab moves through it.
 * Escape closes it and puts focus back on the name; so does picking a page. A click
 * outside (which does nothing else on the page), focus leaving it, or any navigation
 * closes it too. A failed logout opens it again, to show why beside "Log out". Nothing
 * while the session loads (no flicker) or when the API can't be reached (the game works
 * without it).
 */
export function AccountNav() {
  const { state, logout } = useAuth();
  const location = useLocation();
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutFailed, setLogoutFailed] = useState(false);
  // After logging out, the menu is gone: focus goes to "Log in" instead of the page.
  const [focusLogin, setFocusLogin] = useState(false);
  const loginLink = useRef<HTMLAnchorElement>(null);
  // The menu is open on the page it was opened on only: any navigation closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  // Only while logged in: after a logout the menu is gone, and its listeners must be too.
  const open = state.status === 'user' && openOn === location.key;
  const menu = useRef<HTMLDivElement>(null);
  const nameButton = useRef<HTMLButtonElement>(null);
  const listId = useId();
  // The page now, for a logout that ends after the player moved on.
  const locationKey = useRef(location.key);
  // Whether focus is in these links: if they vanish (the session ended), it moves to
  // "Log in" rather than being lost. Removing the focused element fires no blur.
  const focusInside = useRef(false);
  const wasUser = useRef(false);

  useEffect(() => {
    locationKey.current = location.key;
  }, [location.key]);

  useEffect(() => {
    if (focusLogin && loginLink.current) {
      loginLink.current.focus();
      setFocusLogin(false);
    }
  }, [focusLogin, state]);

  // The session ended some other way (e.g. a 401 elsewhere) while focus was in the menu.
  useEffect(() => {
    if (state.status === 'user') {
      wasUser.current = true;
      return;
    }
    if (state.status !== 'anonymous' || !wasUser.current) return;
    wasUser.current = false;
    const lost = !document.activeElement || document.activeElement === document.body;
    if (focusInside.current && lost) loginLink.current?.focus();
  }, [state.status]);

  // While open: a click or tap anywhere else closes it, and so does Escape wherever focus
  // is (Safari doesn't focus a clicked button, so it may be on the page).
  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      const target = event.target as Element;
      if (menu.current?.contains(target)) return;
      setOpenOn(null);
      if (target.closest?.('main')) swallowNextClick();
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setOpenOn(null);
      nameButton.current?.focus();
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  if (state.status === 'loading' || state.status === 'unavailable') return null;

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    setLogoutFailed(false);
    try {
      await logout();
      setOpenOn(null);
      setFocusLogin(true);
    } catch {
      setLogoutFailed(true);
      // The player may have closed the menu meanwhile: the error shows in it.
      setOpenOn(locationKey.current);
    } finally {
      setLoggingOut(false);
    }
  }

  function toggle() {
    setLogoutFailed(false);
    setOpenOn(open ? null : location.key);
  }

  // A page picked from the menu: it closes and focus goes back to the name. Not for a
  // click that opens the page in a new tab or window.
  function pickPage(event: MouseEvent) {
    if (!isPlainClick(event)) return;
    setOpenOn(null);
    nameButton.current?.focus();
  }

  // Tabbing out of the menu closes it (a click elsewhere is handled above).
  function handleMenuBlur(event: FocusEvent) {
    const next = event.relatedTarget as Node | null;
    if (next && !menu.current?.contains(next)) setOpenOn(null);
  }

  function trackFocus(event: FocusEvent) {
    const next = event.relatedTarget as Node | null;
    focusInside.current = event.type === 'focus' || event.currentTarget.contains(next);
  }

  const linkState = authLinkState(location);
  const onAccount = matchPath('/account', location.pathname) !== null;
  return (
    <nav className="account-nav" aria-label="Account" onFocus={trackFocus} onBlur={trackFocus}>
      {/* A live region, always rendered so screen readers pick up the change. Not
          role="status": the game screens use that for their answer feedback. */}
      <span aria-live="polite" className="visually-hidden">
        {loggingOut ? 'Logging out…' : ''}
      </span>
      {state.status === 'user' ? (
        <div className="account-menu" ref={menu} onBlur={handleMenuBlur}>
          {/* Named from the visible text first, so voice control finds it. The name's
              title shows it in full when cut short ("…"); on the span, not the button,
              so screen readers don't hear it again as a description. */}
          <button
            ref={nameButton}
            type="button"
            className={`header-link account-menu-button${onAccount ? ' is-current' : ''}`}
            aria-expanded={open}
            aria-controls={listId}
            aria-label={`${state.user.username}, account menu`}
            onClick={toggle}
          >
            <IslandMark name={state.user.username} />
            <span className="account-menu-label">
              <span className="account-menu-name" title={state.user.username}>
                {state.user.username}
              </span>
              <span className="account-menu-caret" aria-hidden="true" />
            </span>
          </button>
          {/* Hidden when closed. The fold back still shows it for a moment
              (AppHeader.css): inert, so nothing in it takes focus or clicks then. */}
          <div id={listId} className="fold-menu" hidden={!open} inert={!open}>
            <ul className="fold-menu-list">
              <li style={{ '--fold': 0 } as CSSProperties}>
                <NavLink to="/account" className="fold-menu-item" onClick={pickPage}>
                  <AccountIcon className="fold-menu-icon" />
                  Account
                </NavLink>
              </li>
              {state.user.admin && (
                <li style={{ '--fold': 1 } as CSSProperties}>
                  <NavLink to="/statistics" className="fold-menu-item" onClick={pickPage}>
                    <ProfileIcon className="fold-menu-icon" />
                    Statistics
                  </NavLink>
                </li>
              )}
              <li style={{ '--fold': state.user.admin ? 2 : 1 } as CSSProperties}>
                <button
                  type="button"
                  className="fold-menu-item"
                  onClick={handleLogout}
                  aria-disabled={loggingOut ? true : undefined}
                >
                  <LogOutIcon className="fold-menu-icon" />
                  {loggingOut ? 'Logging out…' : 'Log out'}
                </button>
              </li>
            </ul>
            {logoutFailed && (
              <p role="alert" className="account-error">
                Could not log out. Try again.
              </p>
            )}
          </div>
        </div>
      ) : (
        <>
          <NavLink ref={loginLink} to="/login" state={linkState} className="header-link">
            <UnknownIslandIcon className="header-icon header-login-icon" />
            Log in
          </NavLink>
          <NavLink to="/register" state={linkState} className="header-link header-register">
            Register
          </NavLink>
        </>
      )}
    </nav>
  );
}
