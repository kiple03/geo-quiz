import { Link, Outlet, useLocation } from 'react-router';
import { AccountNav } from '../auth/AccountNav';
import { roundConfigFromSearch, roundSearchFor } from '../game/settings';
import './AppShell.css';
import ErrorBoundary from './ErrorBoundary';
import LeaderboardNavLink from './LeaderboardNavLink';

/** Layout shared by every screen: header (with the account links) and the page. */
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
            to menu" from a crashed menu), which remounts the boundary and clears the error. */}
        <ErrorBoundary key={location.key}>
          <Outlet />
        </ErrorBoundary>
      </main>
    </div>
  );
}

export default AppShell;
