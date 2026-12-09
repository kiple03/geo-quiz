import { Outlet, matchPath, useLocation } from 'react-router';
import AppHeader from './AppHeader';
import './AppShell.css';
import ErrorBoundary from './ErrorBoundary';
import HatchPatterns from './HatchPatterns';
import MotionSetting from './MotionSetting';
import ThemeSetting from './ThemeSetting';
import ContourPaper from '../ui/ContourPaper';
import { findGameMode } from '../game/modes/registry';

/**
 * Layout shared by every screen: header (`AppHeader`), the page, and a
 * footer with the theme and animation settings. Every page but a game's (its start
 * screen and its round) has contour paper behind it, with terrain of its own (ADR 0018: game pages stay calm).
 */
function AppShell() {
  const location = useLocation();
  // Only a game's pages, its start screen and its round: /play, /play/a/b and a game
  // that doesn't exist are "not found", which has paper.
  const game =
    matchPath('/games/:modeId', location.pathname) ?? matchPath('/play/:modeId', location.pathname);
  const inGame = game !== null && findGameMode(game.params.modeId) !== undefined;
  return (
    <div className="app-shell">
      <AppHeader />
      <div className="app-sheet">
        {/* The home page is an atlas sheet, with sea and lakes too. */}
        {!inGame && <ContourPaper name={location.pathname} water={location.pathname === '/'} />}
        <main className="app-main">
          {/* location.key changes on every navigation (also to the same path, e.g. "Back
              to menu" from a crashed menu), which clears the error. */}
          <ErrorBoundary resetKey={location.key}>
            <Outlet />
          </ErrorBoundary>
        </main>
      </div>
      <footer className="app-footer">
        <div className="app-footer-inner">
          <ThemeSetting />
          <MotionSetting />
        </div>
      </footer>
      <HatchPatterns />
    </div>
  );
}

export default AppShell;
