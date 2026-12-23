import { Link, Outlet, matchPath, useLocation } from 'react-router';
import AppHeader from './AppHeader';
import './AppShell.css';
import { CameFromContext, useTrackCameFrom } from './cameFrom';
import ErrorBoundary from './ErrorBoundary';
import HatchPatterns from './HatchPatterns';
import { usePageScroll } from './pageScroll';
import ContourPaper from '../ui/ContourPaper';
import { FILL_ID } from '../game/fill/fillSettings';
import { findGameMode } from '../game/modes/registry';

/**
 * Layout shared by every screen: header (`AppHeader`), the page, and a footer with the
 * colophon, which credits the map, data and flag sources (ADR 0026). Every page but a game's (its start
 * screen and its round) has contour paper behind it, with terrain of its own (ADR 0018: game pages stay calm).
 */
function AppShell() {
  const location = useLocation();
  usePageScroll();
  const cameFrom = useTrackCameFrom();
  // Only a game's pages, its start screen and its round: /play, /play/a/b and a game
  // that doesn't exist are "not found", which has paper.
  const game =
    matchPath('/games/:modeId', location.pathname) ?? matchPath('/play/:modeId', location.pathname);
  const inGame =
    game !== null &&
    (findGameMode(game.params.modeId) !== undefined || game.params.modeId === FILL_ID);
  // The player's page is one page with two tabs (ADR 0057): the same paper under both.
  const paper = location.pathname === '/scores' ? '/me' : location.pathname;
  return (
    <div className="app-shell">
      <AppHeader />
      <div className="app-sheet">
        {/* The home page is an atlas sheet, with sea and lakes too. */}
        {!inGame && <ContourPaper name={paper} water={location.pathname === '/'} />}
        <main className="app-main">
          {/* location.key changes on every navigation (also to the same path, e.g. "Back
              to the atlas" from a crashed home page), which clears the error. */}
          <ErrorBoundary resetKey={location.key}>
            <CameFromContext value={cameFrom}>
              <Outlet />
            </CameFromContext>
          </ErrorBoundary>
        </main>
      </div>
      <footer className="app-footer">
        <div className="app-footer-inner">
          <p className="app-colophon-title">
            <span className="note">Paper Globe</span>, an atlas to play ·{' '}
            <Link to="/privacy">Privacy</Link>
          </p>
          <p className="app-colophon-sources">
            Maps: <a href="https://www.naturalearthdata.com/">Natural Earth</a> · Countries:{' '}
            <a href="https://github.com/mledoze/countries">mledoze/countries</a> (ODbL) · Flags:{' '}
            <a href="https://github.com/lipis/flag-icons">flag-icons</a>
          </p>
        </div>
      </footer>
      <HatchPatterns />
    </div>
  );
}

export default AppShell;
