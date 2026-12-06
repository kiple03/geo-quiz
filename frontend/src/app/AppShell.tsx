import { Link, Outlet, matchPath, useLocation } from 'react-router';
import { AccountNav } from '../auth/AccountNav';
import { roundConfigFromSearch, roundSearchFor } from '../game/settings';
import './AppShell.css';
import ErrorBoundary from './ErrorBoundary';
import HatchPatterns from './HatchPatterns';
import LeaderboardNavLink from './LeaderboardNavLink';
import MotionSetting from './MotionSetting';
import ThemeSetting from './ThemeSetting';
import ContourPaper from '../ui/ContourPaper';

/**
 * Layout shared by every screen: header (with the account links), the page, and a
 * footer with the theme and animation settings. Every page but the game's has contour
 * paper behind it, with terrain of its own (ADR 0018: game pages stay calm).
 */
function AppShell() {
  const location = useLocation();
  // Back to the menu with the same round settings (e.g. the region) chosen (ADR 0006).
  const menuSearch = roundSearchFor(
    roundConfigFromSearch('', new URLSearchParams(location.search)),
  );
  // Only the game itself: /play and /play/a/b are "not found", which has paper.
  const inGame = matchPath('/play/:modeId', location.pathname) !== null;
  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-header-inner">
          <Link to={{ pathname: '/', search: menuSearch }} className="app-brand">
            Geo Quiz
          </Link>
          <div className="app-header-links">
            <LeaderboardNavLink />
            <AccountNav />
          </div>
        </div>
      </header>
      <div className="app-sheet">
        {!inGame && <ContourPaper name={location.pathname} />}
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
