import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { scrollToTop } from '../app/pageScroll';
import { useAuth } from '../auth/authContext';
import { isBackFromAuth } from '../auth/returnTo';
import type { AreaCountry } from '../data/areas';
import { useGameData, type GameDataState } from '../data/gameDataContext';
import type { ExtraDatasetId } from '../data/load';
import { warmPaper } from '../map/paper/paperPress';
import { areaOfMode, areaSearchFor } from './areas/areaGames';
import type { RoundConfig } from './engine/types';
import { findGameMode } from './modes/registry';
import { playingRoundFor } from './pendingRound';
import type { GameMode } from './modes/types';
import RoundView from './RoundView';
import { roundTitleParts } from './roundTitle';
import { gameIdOf, roundConfigFromSearch, roundSearchFor } from './settings';
import { shownRoundAt } from './shownResults';
import './game.css';
import CornerGlobe from '../ui/CornerGlobe';
import { autoAdvanceFor, useSpeedrun } from '../settings/speedrun';
import NotFound from '../screens/NotFound';
import PageTitle from '../ui/PageTitle';
import { pageTitle } from '../ui/titles';

/**
 * Runs one game mode, chosen by the `/play/:modeId` route, with the round settings
 * from the URL's search params (ADR 0006).
 */
function GameScreen() {
  const { modeId } = useParams();
  useEffect(warmPaper, []);
  const mode = findGameMode(modeId);
  // What this mode needs, plus the world map that every round shows (the inset map,
  // the results map); a dataset loaded once stays cached (ADR 0007). The map is extra
  // for a mode that doesn't list it: if only it fails, the round goes on without.
  const dataState = roundDataState(useGameData(mode?.datasets), useGameData(roundDatasets(mode)));
  const [searchParams] = useSearchParams();
  const search = searchParams.toString();
  // The speedrun setting is the player's, not the URL's (ADR 0026): a change on the
  // settings page in another tab applies to the next answer, without a new round.
  const autoAdvanceMs = autoAdvanceFor(useSpeedrun().choice);
  // Keyed on the string, so the config only changes when the settings do.
  const config = useMemo(
    () => ({
      ...roundConfigFromSearch(modeId ?? '', new URLSearchParams(search)),
      autoAdvanceMs,
    }),
    [modeId, search, autoAdvanceMs],
  );

  if (!mode) {
    return (
      <NotFound>
        There is no game called <span className="not-found-path">“{modeId}”</span>.
      </NotFound>
    );
  }

  return <RoundScreen mode={mode} config={config} dataState={dataState} />;
}

interface RoundScreenProps {
  mode: GameMode;
  config: RoundConfig;
  dataState: GameDataState;
}

/**
 * The page of a round: its heading, "Leave round" and the round in its card. Shared with "Find
 * it" on counties and states (`areas/AreasScreen`).
 */
export function RoundScreen({ mode, config, dataState }: RoundScreenProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const [roundNumber, setRoundNumber] = useState(0);
  const { state: auth } = useAuth();
  // Back from logging in (or registering) and logged in: a round kept for saving is
  // shown again (ADR 0012).
  const resumeFor =
    auth.status === 'user' && isBackFromAuth(location) ? auth.user.username : undefined;
  // A round left by a known player goes on only for them (ADR 0029): while the session
  // is still loading (e.g. just after a reload), it isn't known who is playing, so the
  // round waits for it rather than deciding without.
  const waitForPlayer =
    auth.status === 'loading' &&
    (shownRoundAt(location.key, config, undefined) ?? playingRoundFor(config, undefined))?.owner !==
      undefined;
  const roundState: GameDataState =
    waitForPlayer && dataState.status === 'ready' ? { status: 'loading' } : dataState;

  // "Find the country · Europe · typing" (ADR 0031): the heading and the tab's title.
  const titleParts = roundTitleParts(mode, config);
  const [title, ...settings] = titleParts;
  return (
    <section className="game-screen">
      <PageTitle title={pageTitle(...titleParts)} />
      <div className="game-title-line">
        <h1>
          {title}
          {settings.map((part) => (
            <span key={part} className="game-region">
              {' '}
              · {part}
            </span>
          ))}
        </h1>
        {/* The round is kept, and the start page offers to go on with it (ADRs 0029, 0052).
          Not on the results (game.css). */}
        <Link
          to={{ pathname: `/games/${gameIdOf(mode.id)}`, search: roundSearchFor(config) }}
          className="leave-round"
        >
          Leave round
        </Link>
      </div>
      {/* The round card: a calm page, only a faint globe in its corner (ADR 0018). */}
      <div className="round-card">
        <CornerGlobe />
        <div className="round-card-body">
          {roundState.status === 'loading' && <p role="status">Loading the game…</p>}
          {roundState.status === 'error' && (
            <div role="alert">
              <p>Could not load the game data.</p>
              <p>{roundState.error.message}</p>
              <button type="button" className="button" onClick={roundState.retry}>
                Try again
              </button>
            </div>
          )}
          {roundState.status === 'ready' && (
            <RoundView
              // A new key starts a fresh round, also when the settings change.
              key={`${mode.id}?${roundSearchFor(config)}#${roundNumber}`}
              mode={mode}
              data={roundState.data}
              config={config}
              resumeFor={resumeFor}
              onPlayAgain={(regions) => {
                // From the end of the results to the new round's first question.
                scrollToTop();
                const next = areaOfMode(mode.id)
                  ? areaSearchFor({ country: regions[0] as AreaCountry, game: 'find' })
                  : roundSearchFor({ ...config, regions });
                // Another region is another key, so a new round by itself (ADR 0051).
                if (next === roundSearchFor(config)) setRoundNumber((n) => n + 1);
                else navigate({ search: next }, { replace: true });
              }}
            />
          )}
        </div>
      </div>
    </section>
  );
}

/**
 * The round's data: everything (`all`) once it has loaded; the mode's own (`own`) when
 * only the extra world map failed, as the round's maps are then left out.
 */
function roundDataState(own: GameDataState, all: GameDataState): GameDataState {
  if (all.status !== 'error' || own.status === 'error') return all;
  return own;
}

/** The datasets a round of `mode` loads: its own, and always the world map. */
function roundDatasets(mode: GameMode | undefined): ExtraDatasetId[] {
  const extra = new Set<ExtraDatasetId>(mode?.datasets);
  extra.add('world');
  return [...extra];
}

export default GameScreen;
