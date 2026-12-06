import { Link, Outlet, useLocation } from 'react-router';
import { AccountNav } from '../auth/AccountNav';
import { roundConfigFromSearch, roundSearchFor } from '../game/settings';
import './AppShell.css';
import ErrorBoundary from './ErrorBoundary';
import HatchPatterns from './HatchPatterns';
import LeaderboardNavLink from './LeaderboardNavLink';
import MotionSetting from './MotionSetting';
import ThemeSetting from './ThemeSetting';

/**
 * Layout shared by every screen: header (with the account links), the page, and a
 * footer with the animation setting.
 */
function AppShell() {
  const location = useLocation();
  // Back to the menu with the same round settings (e.g. the region) chosen (ADR 0006).
  const menuSearch = roundSearchFor(
    roundConfigFromSearch('', new URLSearchParams(location.search)),
  );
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
      <main className="app-main">
        {/* location.key changes on every navigation (also to the same path, e.g. "Back
            to menu" from a crashed menu), which clears the error. */}
        <ErrorBoundary resetKey={location.key}>
          <Outlet />
        </ErrorBoundary>
      </main>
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
