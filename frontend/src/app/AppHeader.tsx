import { Link, matchPath, useLocation } from 'react-router';
import { AccountNav } from '../auth/AccountNav';
import GlobeMark from '../ui/GlobeMark';
import './AppHeader.css';
import { useAtlasSearch, useRememberAtlas } from './atlasSearch';
import DiscoveriesNavLink from './DiscoveriesNavLink';
import IntroLink from './IntroLink';
import LeaderboardNavLink from './LeaderboardNavLink';
import SettingsNavLink from './SettingsNavLink';
import WaitingStrip from './WaitingStrip';
import { useHeaderWayBack } from './wayBack';

/**
 * The header, an atlas page's running head (ADR 0018, Components): "Paper Globe" with a
 * small globe, then Discoveries (the player's globe), Leaderboard, Settings (a compass rose,
 * ADR 0026), a folded map (the home page's intro, ADR 0051; not while a round is played) and the
 * account links (the player's name opens a menu). Pressed again on its page, each of the first
 * four leads back to where the player was (ADR 0058).
 * The home page's own title carries the name, so there the header has only the links.
 * One line, also on a phone. It stays at the top of the screen on every page but the home
 * page and a round (ADR 0040): a round has the whole screen, and on a phone its results
 * keep their map at the top. Under it, a strip with the round left unfinished (ADR 0052).
 */
function AppHeader() {
  const location = useLocation();
  // Back to the menu with the same round settings (e.g. the region) chosen (ADR 0006), also
  // from a page that has none in its URL (ADR 0052).
  const menuSearch = useAtlasSearch();
  useRememberAtlas(menuSearch);
  const back = useHeaderWayBack();
  const home = location.pathname === '/';
  const play = matchPath('/play/:modeId', location.pathname) !== null;
  const kind = play ? ' app-header--play' : home ? '' : ' app-header--fixed';
  return (
    <header className={`app-header${kind}`}>
      <div className="app-header-inner">
        {!home && (
          <Link to={{ pathname: '/', search: menuSearch }} className="app-brand">
            <GlobeMark className="app-brand-globe" />
            <span className="app-brand-name">Paper Globe</span>
          </Link>
        )}
        <div className="app-header-links" data-intro="header-row">
          <nav className="app-main-nav" aria-label="Main" data-intro="header">
            <DiscoveriesNavLink back={back} />
            <LeaderboardNavLink back={back} />
            <SettingsNavLink back={back} />
            <IntroLink search={menuSearch} home={home} />
          </nav>
          <AccountNav />
        </div>
      </div>
      <WaitingStrip />
    </header>
  );
}

export default AppHeader;
