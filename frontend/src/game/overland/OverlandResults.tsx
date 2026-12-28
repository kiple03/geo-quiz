import { useCallback, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router';
import { scrollToTop } from '../../app/pageScroll';
import { requireDataset, type GameData } from '../../data/load';
import {
  isBetterJourney,
  journeyBestFor,
  type JourneyLength,
  type JourneyScore,
} from '../../data/overlandResults';
import { useOverlandResultsApi } from '../../data/overlandResultsContext';
import { FlagImage } from '../../flags/CountryFlag';
import ChipPicker from '../../ui/ChipPicker';
import DegreeFrame from '../../ui/DegreeFrame';
import Glide from '../../ui/Glide';
import PageTitle from '../../ui/PageTitle';
import { pageTitle } from '../../ui/titles';
import { formatFillClock } from '../fill/fillSettings';
import { ignoreHeldEnter } from '../heldEnter';
import OwnSaveNote from '../OwnSaveNote';
import ResultsRow from '../results/ResultsRow';
import '../results/results.css';
import type { ShownJourney } from '../shownResults';
import { feedbackOf } from './feedback';
import { longerThanPerfect, reachedOf, scoreOf, type Journey } from './journey';
import JourneyEnds from './JourneyEnds';
import { journeySlot } from './keptJourney';
import {
  countriesText,
  extraText,
  LENGTH_OPTIONS,
  OVERLAND_ID,
  OVERLAND_TITLE,
  overlandSearchFor,
  overlandTitleParts,
} from './overlandGames';
import OverlandMap, { type CountryLook, type MapLine, type StopNumber } from './OverlandMap';
import {
  countShortest,
  legsOf,
  legsSoFar,
  lineOf,
  shortestRoute,
  shortestRoutes,
  type Borders,
} from './routes';
import { useCountries } from './useCountries';

interface OverlandResultsProps {
  data: GameData;
  borders: Borders;
  journey: Journey;
  /** The id its results are kept under in the tab. */
  journeyId: string;
  /** The player's best of this length before. */
  before: JourneyScore | undefined;
  /** False to hold the save back, until the best before is read. */
  ready: boolean;
  /** The results the player came back to, as they were kept (ADR 0052). */
  shown?: ShownJourney;
  /** Whose journey it is, if known: also while they are logged out. */
  owner: string | undefined;
  onPlayAgain: (next: JourneyLength) => void;
}

/**
 * The end of a journey (ADR 0080), like the other games' (`game/ResultsView`): the count beside a
 * perfect route's, what cost countries, and the map with one route at a time: the player's own,
 * or one of the perfect ones, all of which can be gone through.
 */
function OverlandResults({
  data,
  borders,
  journey,
  journeyId,
  before,
  ready,
  shown,
  owner,
  onPlayAgain,
}: OverlandResultsProps) {
  const { from, to, perfect, named, length } = journey;
  const arrived = journey.end === 'arrived';
  const score = scoreOf(journey);
  const { nameOf, capitalOf } = useCountries(data);
  const line = useMemo(() => lineOf(borders, journey), [borders, journey]);
  const isPerfectRoute = arrived && longerThanPerfect(journey) === 0;
  // The perfect routes to show: not the player's own, if theirs is one.
  const routes = useMemo(() => {
    if (line && isPerfectRoute) return shortestRoutes(borders, from, to, line).slice(1);
    const likeTheirs = shortestRoute(borders, from, to, { liked: reachedOf(journey) })!;
    return shortestRoutes(borders, from, to, likeTheirs);
  }, [borders, from, to, journey, line, isPerfectRoute]);
  const feedback = useMemo(
    () => feedbackOf(borders, journey, line, countShortest(borders, from, to), nameOf),
    [borders, journey, line, from, to, nameOf],
  );

  const [showing, setShowing] = useState<'mine' | 'perfect'>(line ? 'mine' : 'perfect');
  const [routeIndex, setRouteIndex] = useState(0);
  const route = routes[routeIndex] as readonly string[] | undefined;
  const onMine = !route || showing === 'mine';

  // On the player's route: pointed at or focused, and selected by a click, which stays.
  const [pointed, setPointed] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const active = pointed ?? selected;
  // On a perfect one: a country picked by a click.
  const [picked, setPicked] = useState<string>();
  const pickedId = onMine ? (active === null ? undefined : named[active].id) : picked;

  const showMine = () => {
    setShowing('mine');
    setPicked(undefined);
  };
  const select = (index: number) => {
    showMine();
    setSelected(index === selected && onMine ? null : index);
  };
  const showPerfect = (id?: string) => {
    setShowing('perfect');
    setSelected(null);
    setPicked(id === picked ? undefined : id);
  };
  const turn = (by: number) => {
    setRouteIndex((routeIndex + by + routes.length) % routes.length);
    setShowing('perfect');
    setSelected(null);
    setPicked(undefined);
  };
  const pickOnMap = (id: string) => {
    if (!onMine) return setPicked(id === picked ? undefined : id);
    const index = named.findIndex((country) => country.id === id);
    if (index >= 0) select(index);
  };

  const looks = useMemo(() => {
    if (!onMine) return new Map(route.map((id): [string, CountryLook] => [id, 'route']));
    const all = new Map<string, CountryLook>(named.map(({ id }) => [id, 'wrong']));
    for (const id of reachedOf(journey)) {
      all.set(id, !line || line.includes(id) ? 'route' : 'detour');
    }
    return all;
  }, [onMine, route, named, journey, line]);
  const lines = useMemo(() => {
    const mine: MapLine = {
      kind: 'mine',
      legs: line ? legsOf(line) : legsSoFar(borders, journey),
      faint: !onMine,
    };
    if (!route) return [mine];
    const other: MapLine = { kind: 'perfect', legs: legsOf(route), faint: onMine };
    // The faint one under the other.
    return onMine ? [other, mine] : [mine, other];
  }, [borders, journey, line, route, onMine]);
  const numbers = useMemo(() => {
    if (!onMine) {
      return new Map(
        route
          .slice(1, -1)
          .map((id, i): [string, StopNumber] => [id, { n: i + 1, kind: 'perfect' }]),
      );
    }
    return new Map(
      named.map(({ id }, i): [string, StopNumber] => [
        id,
        { n: i + 1, kind: looks.get(id) === 'route' ? 'mine' : 'off' },
      ]),
    );
  }, [onMine, route, named, looks]);
  const frame = useMemo(() => [...new Set([...(line ?? []), ...(route ?? [])])], [line, route]);

  const api = useOverlandResultsApi();
  const send = useCallback(async () => {
    const mine = scoreOf(journey);
    const { length, from, to } = journey;
    const named = journey.named.map(({ id }) => id);
    const bests = await api.save({ length, from, to, named, durationMs: mine.durationMs });
    const best = journeyBestFor(bests, length);
    if (!best || !isBetterJourney(best, mine)) return undefined;
    return `Your best here is still ${scoreText(best)}.`;
  }, [api, journey]);
  // How long after the results showed the journey was saved, s (see `ResultsView`).
  const [shownAt] = useState(() => performance.now());
  const [savedAfter, setSavedAfter] = useState<number | null>(shown?.saved ? 0 : null);
  const onSaved = useCallback(() => setSavedAfter((performance.now() - shownAt) / 1000), [shownAt]);
  const newBest = savedAfter !== null && before !== undefined && isBetterJourney(score, before);
  const isPerfect = arrived && score.extra === 0;
  const [nextLength, setNextLength] = useState(length);

  // They open at the top; "Play again" has the focus all the same (ADR 0005).
  const playAgainRef = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    playAgainRef.current?.focus({ preventScroll: true });
    scrollToTop();
  }, []);

  const time = formatFillClock(score.durationMs);
  const kicker = `${OVERLAND_TITLE}, ${arrived ? 'you arrived' : 'given up'}`;
  const oneOther = isPerfectRoute ? 'Another perfect route' : 'Perfect route';
  const others = isPerfectRoute ? 'Other perfect routes' : 'Perfect routes';

  return (
    <section
      className={`results overland-results${isPerfectRoute ? ' overland-results--perfect' : ''}`}
      aria-labelledby="results-heading"
      style={{ '--count': named.length } as CSSProperties}
    >
      <PageTitle
        title={pageTitle(
          arrived ? countriesText(named.length) : 'Given up',
          ...overlandTitleParts(length),
        )}
        over
      />
      <div className="results-head">
        <div>
          <p className="results-kicker" aria-hidden="true">
            {kicker}
          </p>
          <h2
            id="results-heading"
            className="results-figures"
            aria-label={`${kicker}: ${countriesText(named.length)}, a perfect route has ${perfect}, in ${time}`}
          >
            <span className="results-figure">
              <span className="results-figure-value">{named.length}</span>
              <span className="results-figure-label">
                {named.length === 1 ? 'country' : 'countries'}
              </span>
            </span>
            <span className="results-figure">
              <span className="results-figure-value">{perfect}</span>
              <span className="results-figure-label">perfect</span>
            </span>
            <span className="results-figure">
              <span className="results-figure-value">{time}</span>
              <span className="results-figure-label">time</span>
            </span>
          </h2>
          <JourneyEnds from={from} to={to} nameOf={nameOf} />
          <p className={`overland-feedback note${feedback.good ? ' overland-feedback--good' : ''}`}>
            <strong>{feedback.verdict}</strong> {feedback.rest}
          </p>
        </div>
        {/* Always there, so screen readers hear the cartouche when it appears. */}
        <div className="results-best-slot" aria-live="polite">
          {(isPerfect || newBest) && (
            <p
              className="results-best"
              style={{ '--saved-after': `${isPerfect ? 0 : savedAfter}s` } as CSSProperties}
            >
              <strong className="results-best-title">
                {isPerfect ? 'Perfect route' : 'New best'}
              </strong>{' '}
              {newBest && (
                <span className="results-best-detail">
                  {isPerfect && 'New best. '}Your best was {scoreText(before)}
                </span>
              )}
            </p>
          )}
        </div>
      </div>
      <div className="results-body">
        <div className="round-map">
          {route && (
            <div className="overland-tabs" role="group" aria-label="Route on the map">
              <button type="button" aria-pressed={onMine} onClick={showMine}>
                Your route
              </button>
              <button type="button" aria-pressed={!onMine} onClick={() => showPerfect()}>
                {oneOther}
              </button>
            </div>
          )}
          <DegreeFrame className="round-map-frame">
            <div className="round-map-box">
              <OverlandMap
                world={requireDataset(data, 'world')}
                ends={[from, to]}
                looks={looks}
                lines={lines}
                capitalOf={capitalOf}
                nameOf={nameOf}
                picked={pickedId ? { id: pickedId, key: 0 } : undefined}
                frame={frame}
                numbers={numbers}
                onPick={pickOnMap}
                label={`${onMine ? 'Your route' : oneOther} from ${nameOf(from)} to ${nameOf(to)}`}
              />
            </div>
          </DegreeFrame>
        </div>
        <div>
          {route && (
            <div className="overland-perfect">
              <div className="overland-list-head">
                <button type="button" onClick={() => showPerfect()}>
                  {routes.length > 1 ? others : oneOther}
                </button>
                {routes.length > 1 && (
                  <span className="overland-turn">
                    <button
                      type="button"
                      aria-label="Previous perfect route"
                      onClick={() => turn(-1)}
                    >
                      <svg viewBox="0 0 12 12" aria-hidden="true">
                        <path d="M8 1.5L3.5 6L8 10.5" />
                      </svg>
                    </button>
                    <span aria-live="polite">
                      {routeIndex + 1} of {routes.length}
                    </span>
                    <button type="button" aria-label="Next perfect route" onClick={() => turn(1)}>
                      <svg viewBox="0 0 12 12" aria-hidden="true">
                        <path d="M4 1.5L8.5 6L4 10.5" />
                      </svg>
                    </button>
                  </span>
                )}
              </div>
              <ol className="overland-route">
                {route.slice(1, -1).map((id, i) => (
                  <li key={id}>
                    <button
                      type="button"
                      aria-pressed={!onMine && id === picked}
                      onClick={() => showPerfect(id)}
                    >
                      <span className="overland-route-number">{i + 1}</span>
                      <FlagImage id={id} />
                      {nameOf(id)}
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          )}
          {named.length > 0 && (
            <>
              <div className="overland-list-head">
                <button type="button" onClick={showMine}>
                  Your countries
                </button>
              </div>
              <ol className="results-log" aria-label="Your countries">
                {named.map(({ id, ok }, i) => {
                  const detour = ok && line !== undefined && !line.includes(id);
                  const early = !ok && reachedOf(journey).has(id);
                  return (
                    <ResultsRow
                      key={i}
                      index={i}
                      correct={ok && !detour}
                      picture={<FlagImage id={id} />}
                      active={onMine && active === i}
                      selected={onMine && selected === i}
                      onActive={setPointed}
                      onSelect={select}
                    >
                      {nameOf(id)}
                      {(detour || !ok) && (
                        <span className="results-row-answer note">
                          {detour ? 'A detour' : `Didn’t border your route${early ? ' yet' : ''}`}
                        </span>
                      )}
                    </ResultsRow>
                  );
                })}
              </ol>
            </>
          )}
        </div>
      </div>
      <div className="results-foot">
        {arrived && (
          // Its text changes once the server has answered.
          <Glide>
            <OwnSaveNote
              what="journey"
              round={journey}
              roundId={journeyId}
              slot={journeySlot}
              send={send}
              ready={ready}
              onSaved={onSaved}
              saved={shown?.saved}
              owner={owner}
            />
          </Glide>
        )}
        <ChipPicker
          className="results-regions"
          legend="Next journey"
          name="next"
          options={LENGTH_OPTIONS}
          checked={nextLength}
          onChoose={(value) => setNextLength(value as JourneyLength)}
        />
        <div className="results-actions">
          <button
            ref={playAgainRef}
            type="button"
            className="button button--map"
            // Enter may still be down from the last country.
            onKeyDown={ignoreHeldEnter}
            onClick={() => onPlayAgain(nextLength)}
          >
            Play again
          </button>
          <Link
            className="button"
            to={{ pathname: `/games/${OVERLAND_ID}`, search: overlandSearchFor(nextLength) }}
          >
            Back to the start
          </Link>
        </div>
      </div>
    </section>
  );
}

/** "perfect route, 1:02". */
const scoreText = ({ extra, durationMs }: JourneyScore) =>
  `${extraText(extra)}, ${formatFillClock(durationMs)}`;

export default OverlandResults;
