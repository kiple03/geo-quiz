import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
} from 'react';
import { NavLink, matchPath, useLocation } from 'react-router';
import { useAuth } from './authContext';
import { authLinkState } from './returnTo';

/** The pages in the menu under the player's name: its name is underlined on them. */
const MENU_PAGES = ['/scores', '/scores/*', '/account'];

/**
 * The header's account links (ADR 0011, ADR 0018 Components). Logged out: "Log in" and
 * an outlined "Register". Logged in: the player's name, with the ochre "you" mark, opens
 * a menu (My scores, Account, Log out) that unfolds like a folded map. It is a
 * disclosure (a button and a list of links), not an ARIA menu: Tab moves through it.
 * Escape closes it and puts focus back on the name; so does picking a page. A click
 * outside, focus leaving it, or any navigation closes it too. Nothing while the session
 * loads (no flicker) or when the API can't be reached (the game works without it).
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
  const open = openOn === location.key;
  const menu = useRef<HTMLDivElement>(null);
  const nameButton = useRef<HTMLButtonElement>(null);
  const listId = useId();

  useEffect(() => {
    if (focusLogin && loginLink.current) {
      loginLink.current.focus();
      setFocusLogin(false);
    }
  }, [focusLogin, state]);

  // A click or tap anywhere else closes the menu.
  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (!menu.current?.contains(event.target as Node)) setOpenOn(null);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [open]);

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

  function toggle() {
    setLogoutFailed(false);
    setOpenOn(open ? null : location.key);
  }

  function closeAndRefocus() {
    setOpenOn(null);
    nameButton.current?.focus();
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape' && open) {
      event.preventDefault();
      closeAndRefocus();
    }
  }

  // Tabbing out of the menu closes it (a click elsewhere is handled above).
  function handleBlur(event: FocusEvent) {
    const next = event.relatedTarget as Node | null;
    if (next && !menu.current?.contains(next)) setOpenOn(null);
  }

  const linkState = authLinkState(location);
  const onMenuPage = MENU_PAGES.some((page) => matchPath(page, location.pathname));
  return (
    <nav className="account-nav" aria-label="Account">
      {/* A live region, always rendered so screen readers pick up the change. Not
          role="status": the game screens use that for their answer feedback. */}
      <span aria-live="polite" className="visually-hidden">
        {loggingOut ? 'Logging out…' : ''}
      </span>
      {state.status === 'user' ? (
        <div className="account-menu" ref={menu} onKeyDown={handleKeyDown} onBlur={handleBlur}>
          {/* Named from the visible text first, so voice control finds it. */}
          <button
            ref={nameButton}
            type="button"
            className={`header-link account-menu-button${onMenuPage ? ' is-current' : ''}`}
            aria-expanded={open}
            aria-controls={listId}
            aria-label={`${state.user.username}, account menu`}
            onClick={toggle}
          >
            <span className="you-mark" aria-hidden="true" />
            <span className="account-menu-name">{state.user.username}</span>
            <span className="account-menu-caret" aria-hidden="true" />
          </button>
          {/* Hidden when closed. The fold back still shows it for a moment
              (AppHeader.css): inert, so nothing in it takes focus or clicks then. */}
          <div id={listId} className="fold-menu" hidden={!open} inert={!open}>
            <ul className="fold-menu-list">
              <li style={{ '--fold': 0 } as CSSProperties}>
                <NavLink to="/scores" className="fold-menu-item" onClick={closeAndRefocus}>
                  My scores
                </NavLink>
              </li>
              <li style={{ '--fold': 1 } as CSSProperties}>
                <NavLink to="/account" className="fold-menu-item" onClick={closeAndRefocus}>
                  Account
                </NavLink>
              </li>
              <li style={{ '--fold': 2 } as CSSProperties}>
                <button
                  type="button"
                  className="fold-menu-item"
                  onClick={handleLogout}
                  aria-disabled={loggingOut ? true : undefined}
                >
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
