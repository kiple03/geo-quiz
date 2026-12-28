import { useEffect, type MouseEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import BackLine from '../../app/BackLine';
import type { CityLevel } from '../../data/cities';
import { cityBestFor } from '../../data/cityResults';
import { useGameData } from '../../data/gameDataContext';
import { requireDataset } from '../../data/load';
import { warmPaper } from '../../map/paper/paperPress';
import ChipPicker from '../../ui/ChipPicker';
import Glide from '../../ui/Glide';
import PageTitle from '../../ui/PageTitle';
import ScaleBar from '../../ui/ScaleBar';
import { pageTitle } from '../../ui/titles';
import RegionPicker from '../RegionPicker';
import RegionGlobe from '../start/RegionGlobe';
import '../start/StartScreen.css';
import {
  CHOICE_LABELS,
  CITIES_ID,
  CITIES_TITLE,
  CITY_CHOICES,
  cityAreaLabel,
  citySearchFor,
  citySettingsFrom,
  cityTitleParts,
  sameCitySettings,
  type CityChoice,
} from './cityGames';
import { fitsCities, segmentsOf, type CityRound, type CityRules } from './cityRound';
import {
  CITIES_IN_ROUND,
  CUSTOM_KM,
  CUSTOM_TRIES,
  setCustomRules,
  useCityRules,
} from './cityRules';
import { dropKeptCities } from './keptCities';
import { triesAndKm } from './kmText';
import { useCityBests } from './useCityBests';
import { useWaitingCities } from './useWaitingCities';
import './cities.css';

const LEVEL_TEXTS: Readonly<Record<CityLevel, string>> = {
  easy: 'Famous cities',
  hard: 'More capitals and big cities',
  extreme: 'Smaller, less known cities',
};

/**
 * Find the city's start screen (ADR 0078), `/games/find-the-city`: the sheet and the globe, the
 * region, the level or the player's own rules, the best, and a round left unfinished.
 */
function CityStartScreen() {
  useEffect(warmPaper, []);
  // Asked for already, so the round starts at once.
  const data = useGameData(['world', 'cities']);
  const [searchParams, setSearchParams] = useSearchParams();
  const settings = citySettingsFrom(searchParams);
  const { region, choice } = settings;
  const rules = useCityRules(choice);
  const kept = useWaitingCities()?.round;
  // One that can't be gone on with any more isn't offered.
  const cities = data.status === 'ready' ? requireDataset(data.data, 'cities') : undefined;
  const waiting =
    kept && (!cities || fitsCities(kept, new Set(cities.map(({ name }) => name))))
      ? kept
      : undefined;
  const goOn = waiting && sameCitySettings(waiting, settings) ? waiting : undefined;
  const dropped = waiting && !goOn ? waiting : undefined;
  const { bests } = useCityBests();
  const best = bests && cityBestFor(bests, region, choice);
  const play = { pathname: `/play/${CITIES_ID}`, search: citySearchFor(settings) };
  const choose = (part: Partial<typeof settings>) =>
    setSearchParams(citySearchFor({ ...settings, ...part }), { replace: true });

  return (
    <section className="start-screen start-screen--globe tint-pink">
      <PageTitle title={pageTitle(...cityTitleParts(settings))} />
      <div className="start-sheet">
        <RegionGlobe regions={region ? [region] : []} marks="countries" />
        <div className="start-body">
          <div className="start-head">
            <BackLine />
            <h1 className="start-title">
              <span className="start-tint" aria-hidden="true" />
              {CITIES_TITLE}
            </h1>
            <div className="start-description note">
              <p>
                Place your marker on the map. Miss, and you see how far off you are, and which way
                to go.
              </p>
            </div>
          </div>
          <RegionPicker
            legend="Region"
            regions={region ? [region] : []}
            onChoose={([next = null]) => choose({ region: next })}
          />
          <div className="start-choices">
            <ChipPicker
              legend="Level"
              name="level"
              options={CITY_CHOICES.map((value) => ({ value, label: CHOICE_LABELS[value] }))}
              checked={choice}
              onChoose={(value) => choose({ choice: value as CityChoice })}
            />
            <Glide>
              {choice === 'custom' ? (
                <CustomRules rules={rules} />
              ) : (
                <p className="note city-level">
                  {LEVEL_TEXTS[choice]}, within {rules.km}
                  {'\u00a0'}km
                </p>
              )}
            </Glide>
          </div>
          <Glide>{goOn && <WaitingNote round={goOn} />}</Glide>
          <div className="start-foot">
            {/* A custom round has no best: its rules can be anything. */}
            {bests !== null && choice !== 'custom' && (
              <p className="start-best note" aria-live="polite">
                {best ? (
                  <>
                    Your best here:{' '}
                    <span className="figure">
                      {best.found} of {CITIES_IN_ROUND} {triesAndKm(best)}
                    </span>
                  </>
                ) : (
                  'No round played with these settings yet.'
                )}
              </p>
            )}
            {goOn ? (
              <div className="start-actions">
                <Link className="button button--map" to={play}>
                  Go on with the round
                </Link>
                <Link
                  className="start-new"
                  to={play}
                  onClick={(event) => {
                    if (isPlainClick(event)) dropKeptCities();
                  }}
                >
                  Start a new round
                </Link>
              </div>
            ) : (
              <Link className="button button--map" to={play}>
                Start the round
              </Link>
            )}
            {dropped && (
              <p className="start-dropped note">
                Starting drops your waiting round: {cityAreaLabel(dropped)},{' '}
                {CHOICE_LABELS[dropped.choice].toLowerCase()}, city {dropped.index + 1} of{' '}
                {dropped.cities.length}.
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

const isPlainClick = (event: MouseEvent) =>
  event.button === 0 &&
  !event.defaultPrevented &&
  !(event.metaKey || event.altKey || event.ctrlKey || event.shiftKey);

function WaitingNote({ round }: { round: CityRound }) {
  return (
    <div className="start-waiting">
      <p className="note">
        Your round is waiting at city <span className="figure">{round.index + 1}</span> of{' '}
        <span className="figure">{round.cities.length}</span>.
      </p>
      <ScaleBar className="start-waiting-bar" segments={segmentsOf(round)} />
    </div>
  );
}

/** The player's own rules, kept in the browser. */
function CustomRules({ rules }: { rules: CityRules }) {
  return (
    <div className="custom-rules">
      <ChipPicker
        legend="Cities"
        name="cities"
        options={[
          { value: 'easy', label: 'Famous' },
          { value: 'hard', label: 'Big' },
          { value: 'extreme', label: 'Less known' },
        ]}
        checked={rules.cities}
        onChoose={(value) => setCustomRules({ cities: value as CityLevel })}
      />
      <label className="custom-slider">
        <span className="chip-picker-legend">Marker size</span>
        <span className="figure" aria-hidden="true">
          {rules.km} km
        </span>
        <input
          type="range"
          name="km"
          min={CUSTOM_KM.min}
          max={CUSTOM_KM.max}
          step={CUSTOM_KM.step}
          value={rules.km}
          aria-valuetext={`${rules.km} km`}
          onChange={(event) => setCustomRules({ km: Number(event.target.value) })}
        />
      </label>
      <ChipPicker
        legend="Tries"
        name="tries"
        options={CUSTOM_TRIES.map((n) => ({ value: String(n), label: String(n) }))}
        checked={String(rules.tries)}
        onChoose={(value) => setCustomRules({ tries: Number(value) })}
      />
      <ChipPicker
        legend="After a miss"
        name="tells"
        options={[
          { value: 'km', label: 'Distance' },
          { value: 'direction', label: 'Distance and direction' },
        ]}
        checked={rules.tells}
        onChoose={(value) => setCustomRules({ tells: value as CityRules['tells'] })}
      />
      <ChipPicker
        legend="Country hint"
        name="hint"
        options={[
          { value: 'on', label: 'After a miss' },
          { value: 'off', label: 'Off' },
        ]}
        checked={rules.hint ? 'on' : 'off'}
        onChoose={(value) => setCustomRules({ hint: value === 'on' })}
      />
    </div>
  );
}

export default CityStartScreen;
