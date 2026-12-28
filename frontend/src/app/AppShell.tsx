import { useCallback, useMemo, useState } from 'react';
import { Link, Outlet, matchPath, useLocation } from 'react-router';
import AppHeader from './AppHeader';
import './AppShell.css';
import './OldPaper.css';
import { CameFromContext, useTrackCameFrom } from './cameFrom';
import ErrorBoundary from './ErrorBoundary';
import HatchPatterns from './HatchPatterns';
import { usePageScroll } from './pageScroll';
import ContourPaper from '../ui/ContourPaper';
import SeaChart from '../ui/SeaChart';
import { gameTitleAt, ownGames } from '../game/games';
import { VOYAGE_ID } from '../game/voyage/voyageId';
import { IntroContext } from '../screens/home/introState';

/**
 * Layout shared by every screen: header (`AppHeader`), the page, and a footer with the
 * colophon, which credits the map, data and flag sources (ADR 0026). Every page but a game's (its start
 * screen, but a collection's, and its round) has paper behind it (ADR 0018: game pages stay calm): contour lines with
 * terrain of its own, old paper without lines on players' globes and scores (ADR 0059), or a sea
 * chart on the leaderboards (ADR 0063); the Daily voyage has the day's old paper at night too.
 */
function AppShell() {
  const location = useLocation();
  usePageScroll();
  const cameFrom = useTrackCameFrom();
  const [closeIntro, setCloseIntro] = useState<(() => void) | null>(null);
  // Always the same function, as the intro's effect depends on it. A function is its own
  // updater to React: wrapped, it is kept.
  const setClose = useCallback((close: typeof closeIntro) => setCloseIntro(() => close), []);
  const intro = useMemo(() => ({ close: closeIntro, setClose }), [closeIntro, setClose]);
  // Only a game's pages, its start screen and its round: /play, /play/a/b and a game
  // that doesn't exist are "not found", which has paper.
  const game =
    matchPath('/games/:modeId', location.pathname) ?? matchPath('/play/:modeId', location.pathname);
  // A collection's start page (ADR 0077) is a book on the atlas, as the home page's.
  const collection = ownGames.some(
    (own) => own.collection && location.pathname === `/games/${own.page}`,
  );
  const inGame =
    game !== null &&
    !collection &&
    (gameTitleAt(game.params.modeId) !== undefined || location.pathname === `/play/${VOYAGE_ID}`);
  // The player's page is one page with two tabs (ADR 0057): the same paper under both, and
  // under other players' pages (ADR 0060) and the admin's statistics (ADR 0071).
  const oldPaper =
    location.pathname === '/me' ||
    location.pathname === '/scores' ||
    location.pathname === '/statistics' ||
    matchPath('/players/:username', location.pathname) !== null;
  const voyage = location.pathname === '/voyage';
  const allBoards = location.pathname === '/leaderboard';
  const seaChart = allBoards || matchPath('/leaderboard/:modeId', location.pathname) !== null;
  return (
    <CameFromContext value={cameFrom}>
      <IntroContext value={intro}>
        <div className="app-shell">
          <AppHeader />
          <div className="app-sheet">
            {/* The home page is an atlas sheet, with sea and lakes too. */}
            {!inGame && !oldPaper && !voyage && !seaChart && (
              <ContourPaper name={location.pathname} water={location.pathname === '/'} />
            )}
            {(oldPaper || voyage) && <div className="old-paper" aria-hidden="true" />}
            {seaChart && <SeaChart titled={allBoards} />}
            <main className="app-main">
              {/* location.key changes on every navigation (also to the same path, e.g. "Back
              to the atlas" from a crashed home page), which clears the error. */}
              <ErrorBoundary resetKey={location.key}>
                <Outlet />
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
                Maps: <a href="https://www.naturalearthdata.com/">Natural Earth</a>,{' '}
                <a href="https://www.kartverket.no/">Kartverket</a> (CC BY 4.0),{' '}
                <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>{' '}
                (ODbL) · Countries:{' '}
                <a href="https://github.com/mledoze/countries">mledoze/countries</a> (ODbL) · Flags:{' '}
                <a href="https://github.com/lipis/flag-icons">flag-icons</a>
              </p>
            </div>
          </footer>
          <HatchPatterns />
        </div>
      </IntroContext>
    </CameFromContext>
  );
}

export default AppShell;
