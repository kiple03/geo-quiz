import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { scrollToTop } from '../../app/pageScroll';
import { useAuth } from '../../auth/authContext';
import { isBackFromAuth } from '../../auth/returnTo';
import { useGameData } from '../../data/gameDataContext';
import { warmPaper } from '../../map/paper/paperPress';
import PageTitle from '../../ui/PageTitle';
import { pageTitle } from '../../ui/titles';
import FillPlay from './FillPlay';
import { dropShownResults, shownMapAt } from '../shownResults';
import { fillSearchFor, fillSettingsFromSearch, fillTitleParts } from './fillSettings';
import { dropFinishedFill, playingFillOwner } from './keptGame';
import './FillScreen.css';

/** Fill the map at `/play/fill-the-map` (ADRs 0044, 0047), with its settings from the URL. */
function FillScreen() {
  useEffect(warmPaper, []);
  const [searchParams] = useSearchParams();
  const search = searchParams.toString();
  const settings = useMemo(() => fillSettingsFromSearch(new URLSearchParams(search)), [search]);
  const dataState = useGameData(['world']);
  const { state: auth } = useAuth();
  const [gameNumber, setGameNumber] = useState(0);
  const player = auth.status === 'user' ? auth.user.username : undefined;
  const location = useLocation();
  const navigate = useNavigate();
  // Back from logging in: a game kept for saving is shown again (ADR 0047).
  const resumeFor = player !== undefined && isBackFromAuth(location) ? player : undefined;
  // A game left by a known player goes on only for them (ADR 0029): wait for the session.
  const waitForPlayer =
    auth.status === 'loading' &&
    (shownMapAt(location.key, settings, undefined)?.owner ?? playingFillOwner(settings)) !==
      undefined;
  const loading = dataState.status === 'loading' || waitForPlayer;

  return (
    <section className="fill-screen">
      <PageTitle title={pageTitle(...fillTitleParts(settings))} />
      {loading && <p role="status">Loading the map…</p>}
      {dataState.status === 'error' && (
        <div role="alert">
          <p>Could not load the map.</p>
          <p>{dataState.error.message}</p>
          <button type="button" className="button" onClick={dataState.retry}>
            Try again
          </button>
        </div>
      )}
      {!loading && dataState.status === 'ready' && (
        <FillPlay
          // A new key starts a fresh game, also when the settings change.
          key={`${fillSearchFor(settings)}#${gameNumber}`}
          data={dataState.data}
          settings={settings}
          player={player}
          resumeFor={gameNumber === 0 ? resumeFor : undefined}
          onNotTheirs={() => setGameNumber((n) => n + 1)}
          onPlayAgain={(region) => {
            dropFinishedFill();
            dropShownResults();
            scrollToTop();
            // Another region is another key, so a new game by itself (ADR 0051).
            if (region === settings.region) setGameNumber((n) => n + 1);
            else navigate({ search: fillSearchFor({ ...settings, region }) }, { replace: true });
          }}
        />
      )}
    </section>
  );
}

export default FillScreen;
