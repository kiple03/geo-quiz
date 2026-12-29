import { useCallback, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router';
import { useAtlasSearch } from '../../app/atlasSearch';
import { scrollToTop } from '../../app/pageScroll';
import type { City } from '../../data/cities';
import { countryName, requireDataset, type GameData } from '../../data/load';
import CountryFlag from '../../flags/CountryFlag';
import { formatKm } from '../../map/distance';
import { ordinal } from '../../screens/format';
import { motionEnabled } from '../../settings/motion';
import DegreeFrame from '../../ui/DegreeFrame';
import Glide from '../../ui/Glide';
import PageTitle from '../../ui/PageTitle';
import ScaleBar from '../../ui/ScaleBar';
import { pageTitle } from '../../ui/titles';
import RegionPicker from '../RegionPicker';
import { roundConfigFromSearch, roundSearchFor } from '../settings';
import ResultsRow from '../results/ResultsRow';
import '../results/results.css';
import type { ShownCities } from '../shownResults';
import {
  CHOICE_LABELS,
  CITIES_ID,
  CITIES_TITLE,
  cityAreaLabel,
  citySearchFor,
  cityTitleParts,
  type CitySettings,
} from './cityGames';
import CityMap from './CityMap';
import { isBetterScore, isFound, kmOf, scoreOf, segmentsOf } from './cityRound';
import type { CityRound, CityScore } from './cityRound';
import CitySaveNote from './CitySaveNote';
import { ignoreHeldEnter } from '../heldEnter';
import { kmText, triesAndKm } from './kmText';
import { useRegionOnMap } from './useRegionOnMap';

interface CityResultsProps {
  data: GameData;
  byName: ReadonlyMap<string, City>;
  round: CityRound;
  /** The id its results are kept under in the tab. */
  roundId: string;
  /** The player's best before this round. */
  before: CityScore | undefined;
  /** False to hold the save back, until the best before is read. */
  ready: boolean;
  /** The results the player came back to, as they were kept (ADR 0052). */
  shown?: ShownCities;
  /** Whose round it is, if known: also while they are logged out. */
  owner: string | undefined;
  onPlayAgain: (next: CitySettings) => void;
}

/**
 * The end of a round (ADR 0078), like the other games' (`game/ResultsView`): how many were found
 * in how many tries, how far off the last guesses were, the cities on the map beside the log, and the way on.
 */
function CityResults({
  data,
  byName,
  round,
  roundId,
  before,
  ready,
  shown,
  owner,
  onPlayAgain,
}: CityResultsProps) {
  const score = scoreOf(round);
  const { region, choice, cities, answers } = round;
  const { frame, inPlay } = useRegionOnMap(data, region);
  // Pointed at or focused, and selected by a click, which stays.
  const [pointed, setPointed] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const active = pointed ?? selected;
  const logRef = useRef<HTMLOListElement>(null);
  const toggle = (index: number | null) => setSelected((old) => (index === old ? null : index));
  const pickOnMap = (index: number | null) => {
    toggle(index);
    if (index === null || index === selected) return;
    // Its row may be off the screen.
    logRef.current?.children[index]?.scrollIntoView?.({
      block: 'nearest',
      behavior: motionEnabled() ? 'smooth' : 'auto',
    });
  };
  // How long after the results showed the round was saved, s (see `ResultsView`).
  const [shownAt] = useState(() => performance.now());
  const [savedAfter, setSavedAfter] = useState<number | null>(shown?.saved ? 0 : null);
  const onSaved = useCallback(() => setSavedAfter((performance.now() - shownAt) / 1000), [shownAt]);
  const newBest = savedAfter !== null && before !== undefined && isBetterScore(score, before);
  const [nextRegion, setNextRegion] = useState(region);
  // This game has no territories: the home page keeps the setting it had.
  const atlasSearch = useAtlasSearch();
  const { territories } = roundConfigFromSearch('', new URLSearchParams(atlasSearch));

  // They open at the top; "Play again" has the focus all the same (ADR 0005).
  const playAgainRef = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    playAgainRef.current?.focus({ preventScroll: true });
    scrollToTop();
  }, []);

  return (
    <section
      className="results city-results"
      aria-labelledby="results-heading"
      style={{ '--count': cities.length } as CSSProperties}
    >
      <PageTitle
        title={pageTitle(`${score.found} of ${cities.length}`, ...cityTitleParts(round))}
        over
      />
      <div className="results-head">
        <div>
          <p className="results-kicker" aria-hidden="true">
            Round complete
          </p>
          <h2
            id="results-heading"
            className="results-figures"
            aria-label={`Round complete: ${score.found} of ${cities.length} found in ${score.tries} tries, ${formatKm(score.km)} km off in total`}
          >
            <span className="results-figure">
              <span className="results-figure-value">{score.found}</span>
              <span className="results-figure-label">of {cities.length} found</span>
            </span>
            <span className="results-figure">
              <span className="results-figure-value">{score.tries}</span>
              <span className="results-figure-label">tries</span>
            </span>
          </h2>
          <p className="results-meta note">
            <strong>{CITIES_TITLE}</strong>, {region ? cityAreaLabel(round) : 'the whole world'},{' '}
            {CHOICE_LABELS[choice].toLowerCase()}
          </p>
        </div>
        {/* Always there, so screen readers hear the cartouche when it appears. */}
        <div className="results-best-slot" aria-live="polite">
          {newBest && (
            <p
              className="results-best"
              style={{ '--saved-after': `${savedAfter}s` } as CSSProperties}
            >
              <strong className="results-best-title">New best</strong>{' '}
              <span className="results-best-detail">
                Your best was {before.found} of {cities.length} {triesAndKm(before)}
              </span>
            </p>
          )}
        </div>
      </div>
      <ScaleBar className="results-scale" segments={segmentsOf(round)} />
      <div className="results-body">
        <div className="round-map">
          <DegreeFrame className="round-map-frame">
            <div className="round-map-box">
              <CityMap
                world={requireDataset(data, 'world')}
                homeArea={frame}
                inPlay={inPlay}
                marks={cities.map((name, i) => ({
                  at: byName.get(name)!.at,
                  kind: isFound(round, answers[i]) ? 'number-right' : 'number-wrong',
                  on: i === active,
                  label: i === active ? name : undefined,
                }))}
                areas={cities.map((name) => {
                  const { at, radius } = byName.get(name)!;
                  return { at, km: radius, kind: 'city' };
                })}
                show={selected === null ? undefined : [byName.get(cities[selected])!.at]}
                onPickMark={pickOnMap}
              />
            </div>
          </DegreeFrame>
        </div>
        <div>
          <ol ref={logRef} className="results-log" aria-label="Every city">
            {cities.map((name, i) => {
              const answer = answers[i];
              const found = isFound(round, answer);
              const { country } = byName.get(name)!;
              return (
                <ResultsRow
                  key={name}
                  index={i}
                  correct={found}
                  picture={<CountryFlag data={data} id={country} />}
                  figure={<span className="city-row-km">{kmText(kmOf(answer))}</span>}
                  active={active === i}
                  selected={selected === i}
                  onActive={setPointed}
                  onSelect={toggle}
                >
                  {name}, <span className="city-row-country">{countryName(data, country)}</span>
                  <span className="results-row-answer note">
                    {found ? `${ordinal(answer.guesses.length)} try` : 'Not found'}
                    {answer.hinted && ', with the country shown'}
                  </span>
                </ResultsRow>
              );
            })}
          </ol>
          {/* A sum under the km; the heading says it too. */}
          <p className="city-total" aria-hidden="true">
            <span className="note">km off in total</span>
            <strong>{kmText(score.km)}</strong>
          </p>
        </div>
      </div>
      <div className="results-foot">
        {choice !== 'custom' && (
          // Its text changes once the server has answered.
          <Glide>
            <CitySaveNote
              round={round}
              level={choice}
              roundId={roundId}
              ready={ready}
              onSaved={onSaved}
              saved={shown?.saved}
              owner={owner}
            />
          </Glide>
        )}
        <RegionPicker
          legend="Region for the next round"
          regions={nextRegion ? [nextRegion] : []}
          onChoose={([next = null]) => setNextRegion(next)}
          className="results-regions"
        />
        <div className="results-actions">
          <button
            ref={playAgainRef}
            type="button"
            className="button button--map"
            // Enter may still be down from the last question's button.
            onKeyDown={ignoreHeldEnter}
            onClick={() => onPlayAgain({ region: nextRegion, choice })}
          >
            Play again
          </button>
          <Link
            className="button"
            to={{
              pathname: `/games/${CITIES_ID}`,
              search: citySearchFor({ region: nextRegion, choice }),
            }}
          >
            Change level
          </Link>
          {/* Back to the home page with the region picked above chosen, as in the other games. */}
          <Link
            className="button"
            to={{
              pathname: '/',
              search: roundSearchFor({ regions: nextRegion ? [nextRegion] : [], territories }),
            }}
          >
            Back to the atlas
          </Link>
        </div>
      </div>
    </section>
  );
}

export default CityResults;
