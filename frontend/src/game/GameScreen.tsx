import { useMemo, useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router';
import { useAuth } from '../auth/authContext';
import { isBackFromAuth } from '../auth/returnTo';
import { useGameData } from '../data/gameDataContext';
import { findGameMode } from './modes/registry';
import { regionsLabel } from './regions';
import RoundView from './RoundView';
import { roundConfigFromSearch, roundSearchFor } from './settings';
import './game.css';

/**
 * Runs one game mode, chosen by the `/play/:modeId` route, with the round settings
 * from the URL's search params (ADR 0006).
 */
function GameScreen() {
  const { modeId } = useParams();
  const mode = findGameMode(modeId);
  // Only what this mode needs; a dataset loaded once stays cached (ADR 0007).
  const dataState = useGameData(mode?.datasets);
  const [roundNumber, setRoundNumber] = useState(0);
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const { state: auth } = useAuth();
  // Back from logging in (or registering) and logged in: a round kept for saving is
  // shown again (ADR 0012). Anything else, like a reload, starts a new round.
  const resumeFor =
    auth.status === 'user' && isBackFromAuth(location) ? auth.user.username : undefined;
  const search = searchParams.toString();
  // Keyed on the string, so the config only changes when the settings do.
  const config = useMemo(
    () => roundConfigFromSearch(modeId ?? '', new URLSearchParams(search)),
    [modeId, search],
  );

  if (!mode) {
    return (
      <section>
        <h1>Unknown game mode</h1>
        <p>
          There is no game mode called “{modeId}”. <Link to="/">Back to the menu</Link>
        </p>
      </section>
    );
  }

  const regionLabel = regionsLabel(config.regions);
  return (
    <section className="game-screen">
      <h1>
        {mode.title}
        {regionLabel && <span className="game-region"> · {regionLabel}</span>}
      </h1>
      {dataState.status === 'loading' && <p role="status">Loading the game…</p>}
      {dataState.status === 'error' && (
        <div role="alert">
          <p>Could not load the game data.</p>
          <p>{dataState.error.message}</p>
          <button type="button" className="button" onClick={dataState.retry}>
            Try again
          </button>
        </div>
      )}
      {dataState.status === 'ready' && (
        <RoundView
          // A new key starts a fresh round, also when the settings change.
          key={`${mode.id}?${roundSearchFor(config)}#${roundNumber}`}
          mode={mode}
          data={dataState.data}
          config={config}
          resumeFor={resumeFor}
          onPlayAgain={() => setRoundNumber((n) => n + 1)}
        />
      )}
    </section>
  );
}

export default GameScreen;
