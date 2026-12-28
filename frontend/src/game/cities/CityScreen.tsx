import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { scrollToTop } from '../../app/pageScroll';
import { useAuth } from '../../auth/authContext';
import { isBackFromAuth } from '../../auth/returnTo';
import { useGameData } from '../../data/gameDataContext';
import { warmPaper } from '../../map/paper/paperPress';
import PageTitle from '../../ui/PageTitle';
import { pageTitle } from '../../ui/titles';
import { dropShownResults, shownCitiesAt } from '../shownResults';
import {
  CHOICE_LABELS,
  CITIES_ID,
  CITIES_TITLE,
  cityAreaLabel,
  citySearchFor,
  citySettingsFrom,
  cityTitleParts,
  sameCitySettings,
} from './cityGames';
import CityPlay from './CityPlay';
import { dropKeptCities, waitingCities } from './keptCities';
import '../game.css';
import './cities.css';

/** Find the city at `/play/find-the-city` (ADR 0078), with its settings from the URL. */
function CityScreen() {
  useEffect(warmPaper, []);
  const [searchParams] = useSearchParams();
  const search = searchParams.toString();
  const settings = useMemo(() => citySettingsFrom(new URLSearchParams(search)), [search]);
  const data = useGameData(['world', 'cities']);
  const { state: auth } = useAuth();
  const [roundNumber, setRoundNumber] = useState(0);
  const player = auth.status === 'user' ? auth.user.username : undefined;
  const location = useLocation();
  const navigate = useNavigate();
  // Back from logging in: a round kept for saving is shown again.
  const resumeFor = player !== undefined && isBackFromAuth(location) ? player : undefined;
  // A round left by a known player goes on only for them (ADR 0029): wait for the session.
  const waiting = waitingCities(undefined);
  const owner =
    shownCitiesAt(location.key, settings, undefined)?.owner ??
    (waiting && sameCitySettings(waiting.round, settings) ? waiting.owner : undefined);
  const loading = data.status === 'loading' || (auth.status === 'loading' && owner !== undefined);

  return (
    <section className="game-screen">
      <PageTitle title={pageTitle(...cityTitleParts(settings))} />
      <div className="game-title-line">
        <h1>
          {CITIES_TITLE}
          <span className="game-region">
            {' '}
            · {cityAreaLabel(settings)} · {CHOICE_LABELS[settings.choice]}
          </span>
        </h1>
        {/* The round is kept, and the start page offers to go on with it (ADR 0052). */}
        <Link
          className="leave-round"
          to={{ pathname: `/games/${CITIES_ID}`, search: citySearchFor(settings) }}
        >
          Leave round
        </Link>
      </div>
      <div className="round-card">
        <div className="round-card-body">
          {loading && <p role="status">Loading the game…</p>}
          {data.status === 'error' && (
            <div role="alert">
              <p>Could not load the game data.</p>
              <p>{data.error.message}</p>
              <button type="button" className="button" onClick={data.retry}>
                Try again
              </button>
            </div>
          )}
          {!loading && data.status === 'ready' && (
            <CityPlay
              // A new key starts a fresh round, also when the settings change.
              key={`${citySearchFor(settings)}#${roundNumber}`}
              data={data.data}
              settings={settings}
              player={player}
              resumeFor={roundNumber === 0 ? resumeFor : undefined}
              onNotTheirs={() => setRoundNumber((n) => n + 1)}
              onPlayAgain={(next) => {
                dropKeptCities();
                dropShownResults();
                scrollToTop();
                if (sameCitySettings(next, settings)) setRoundNumber((n) => n + 1);
                else navigate({ search: citySearchFor(next) }, { replace: true });
              }}
            />
          )}
        </div>
      </div>
    </section>
  );
}

export default CityScreen;
