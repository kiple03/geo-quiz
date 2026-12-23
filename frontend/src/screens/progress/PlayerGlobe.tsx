import { useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { requireDataset, type GameData } from '../../data/load';
import { GLOBE_GAMES, type GlobeGame, type Progress } from '../../data/progress';
import CountryFlag from '../../flags/CountryFlag';
import { findRegionByName } from '../../game/regions';
import { useGlobePaint } from './globe/useGlobePaint';
import { regionView } from './globeView';
import DiscoveredSwatch from './DiscoveredSwatch';
import './PlayerGlobe.css';
import ProgressGlobe, { type ProgressGlobeHandle } from './ProgressGlobe';
import RegionList from './RegionList';
import {
  countStates,
  GAME_LABELS,
  globeCountries,
  STATE_MEANINGS,
  STATE_TITLES,
  STATE_WORDS,
  stateOf,
} from './states';
import StateSwatch from './StateSwatch';

const MAP_PARAM = 'map';

interface PlayerGlobeProps {
  data: GameData;
  progress: Progress;
  /** A line about the chosen globe, above the regions (on a phone above the globe). */
  line?: (game: GlobeGame) => ReactNode;
}

/**
 * A player's globes (ADRs 0057, 0059) with the switch between them (`?map=capitals`), and the
 * regions beside them or below. On Discoveries and on every player's page (ADR 0060), so
 * its words never say whose they are.
 */
function PlayerGlobe({ data, progress, line }: PlayerGlobeProps) {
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
    <div className={`my-page-body${line ? ' my-page-body--line' : ''}`}>
      {line && <div className="my-page-line">{line(game)}</div>}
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
              {state === 'discovered' ? <DiscoveredSwatch /> : <StateSwatch state={state} />}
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

export default PlayerGlobe;
