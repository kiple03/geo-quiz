import { useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import BackLine from '../app/BackLine';
import { useAuth } from '../auth/authContext';
import { authLinkState } from '../auth/returnTo';
import { useGameData } from '../data/gameDataContext';
import { requireDataset, type GameData } from '../data/load';
import { GLOBE_GAMES, type GlobeGame, type Progress } from '../data/progress';
import CountryFlag from '../flags/CountryFlag';
import { findRegionByName } from '../game/regions';
import PageTitle from '../ui/PageTitle';
import { pageTitle } from '../ui/titles';
import './MyPageScreen.css';
import MyPageHead from './progress/MyPageHead';
import { useGlobePaint } from './progress/globe/useGlobePaint';
import { regionView } from './progress/globeView';
import ProgressGlobe, { type ProgressGlobeHandle } from './progress/ProgressGlobe';
import RegionList from './progress/RegionList';
import {
  countStates,
  GAME_LABELS,
  globeCountries,
  STATE_MEANINGS,
  STATE_TITLES,
  STATE_WORDS,
  stateOf,
} from './progress/states';
import StateSwatch from './progress/StateSwatch';
import { useMyProgress } from './progress/useMyProgress';

/**
 * The player's own page (ADR 0057), `/me`, named "Discoveries" (ADR 0058): a globe of the
 * countries they have discovered, one each for the country, capital and flag games
 * (`?map=capitals`), and the regions beside it (ADR 0059). Its other tab is My scores. Logged
 * out it says what an account gives.
 */
function MyPageScreen() {
  const { state } = useAuth();
  const location = useLocation();
  const headingRef = useRef<HTMLHeadingElement>(null);
  return (
    <section className="my-page">
      <PageTitle title={pageTitle('Discoveries')} />
      <BackLine />
      {state.status === 'user' ? (
        <>
          <MyPageHead headingRef={headingRef} />
          <GlobeTab focusHeading={() => headingRef.current?.focus()} />
        </>
      ) : (
        <>
          <h1>Discoveries</h1>
          {state.status === 'loading' && <p>Loading…</p>}
          {state.status === 'unavailable' && (
            <p>Can’t reach the server right now, so your discoveries can’t be shown.</p>
          )}
          {state.status === 'anonymous' && (
            <p>
              <Link to="/login" state={authLinkState(location)}>
                Log in
              </Link>{' '}
              or{' '}
              <Link to="/register" state={authLinkState(location)}>
                register
              </Link>{' '}
              to get a globe of your own, with the countries you have discovered.
            </p>
          )}
        </>
      )}
    </section>
  );
}

/** The globe once everything is there; until then its place, or why it can't be shown. */
function GlobeTab({ focusHeading }: { focusHeading: () => void }) {
  const { mine, retry } = useMyProgress();
  const data = useGameData(['world']);
  if (mine.status === 'error' || data.status === 'error') {
    const unreachable = mine.status === 'error' && mine.unreachable;
    return (
      <div role="alert" className="my-page-error">
        <p>
          {unreachable
            ? 'Can’t reach the server right now, so your globe can’t be shown.'
            : 'Something went wrong loading your globe.'}
        </p>
        <button
          type="button"
          className="button"
          onClick={() => {
            // The button is about to go.
            focusHeading();
            if (mine.status === 'error') retry();
            if (data.status === 'error') data.retry();
          }}
        >
          Try again
        </button>
      </div>
    );
  }
  if (mine.status !== 'ready' || data.status !== 'ready') {
    return <p className="my-page-loading">Loading your globe…</p>;
  }
  return <Globe data={data.data} progress={mine.progress} />;
}

const MAP_PARAM = 'map';

function Globe({ data, progress }: { data: GameData; progress: Progress }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const game = GLOBE_GAMES.find((g) => g === searchParams.get(MAP_PARAM)) ?? GLOBE_GAMES[0];
  const [open, setOpen] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const globe = useRef<ProgressGlobeHandle>(null);
  const world = requireDataset(data, 'world');
  const { countries } = data;
  const map = progress[game];
  const own = globeCountries(countries);
  const { discovered, undiscovered } = countStates(map, own);
  const { paint, regions, plain, usePlain, repaint, attempt } = useGlobePaint({
    world,
    countries,
    map,
    game,
  });

  const choose = (next: GlobeGame) =>
    setSearchParams(next === GLOBE_GAMES[0] ? {} : { [MAP_PARAM]: next }, { replace: true });

  return (
    <div className="my-page-body">
      <div className="my-page-globe">
        <p className="my-page-sum note">
          {discovered} discovered, {undiscovered} undiscovered
        </p>
        <fieldset className="map-switch">
          <legend className="visually-hidden">Globe</legend>
          {GLOBE_GAMES.map((option) => {
            return (
              <label key={option}>
                <input
                  type="radio"
                  name="globe-map"
                  value={option}
                  checked={option === game}
                  onChange={() => choose(option)}
                />
                <span>
                  <b>{GAME_LABELS[option]}</b>{' '}
                  <span className="map-switch-count">
                    <span className="figure">{countStates(progress[option], own).discovered}</span>{' '}
                    of {own.length}
                    <span className="visually-hidden"> discovered</span>
                  </span>
                </span>
              </label>
            );
          })}
        </fieldset>
        <ProgressGlobe
          ref={globe}
          world={world}
          countries={countries}
          paint={paint}
          plain={plain}
          onFailed={usePlain}
          onLost={repaint}
          attempt={attempt}
          capitals={game === 'capitals'}
          picked={picked}
          onPick={setPicked}
        />
        <GlobeSlot data={data} progress={progress} picked={picked} />
      </div>
      <RegionList
        countries={countries}
        map={map}
        pictures={regions}
        open={open}
        onOpen={(region) => {
          setOpen(region);
          if (region) globe.current?.turnTo(regionView(region));
        }}
        picked={picked}
        onPick={(id) => {
          setPicked(id);
          globe.current?.turnToCountry(id);
        }}
      />
    </div>
  );
}

/** Under the globe: its key, or the picked country in all three games. Always as high. */
function GlobeSlot({
  data,
  progress,
  picked,
}: {
  data: GameData;
  progress: Progress;
  picked: string | null;
}) {
  const country = picked === null ? undefined : data.countriesById.get(picked);
  return (
    <div className="globe-slot" aria-live="polite">
      {country ? (
        <>
          <p className="globe-slot-country">
            <CountryFlag data={data} id={country.id} />
            <span className="lettering">{country.name}</span>
          </p>
          <ul className="globe-key">
            {GLOBE_GAMES.map((game) => {
              const state = stateOf(progress[game], country.id);
              return (
                <li key={game}>
                  <StateSwatch state={state} tint={findRegionByName(country.region)?.tint} />
                  <span>
                    {GAME_LABELS[game]} <span className="note">{STATE_WORDS[state]}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <ul className="globe-key" aria-label="Key">
          {(['discovered', 'spotted', 'undiscovered'] as const).map((state) => (
            <li key={state}>
              <StateSwatch state={state} />
              <span>
                {STATE_TITLES[state]} <span className="note">{STATE_MEANINGS[state]}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default MyPageScreen;
