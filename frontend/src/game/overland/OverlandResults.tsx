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
import DegreeFrame from '../../ui/DegreeFrame';
import Glide from '../../ui/Glide';
import Ink from '../../ui/Ink';
import PageTitle from '../../ui/PageTitle';
import { pageTitle } from '../../ui/titles';
import { formatFillClock } from '../fill/fillSettings';
import { ignoreHeldEnter } from '../heldEnter';
import OwnSaveNote from '../OwnSaveNote';
import ResultsRow from '../results/ResultsRow';
import '../results/results.css';
import type { ShownJourney } from '../shownResults';
import CountBars from './CountBars';
import { countOf, reachedOf, scoreOf, shownIn, type Journey } from './journey';
import JourneyEnds from './JourneyEnds';
import { journeySlot } from './keptJourney';
import {
  countriesText,
  extraText,
  OVERLAND_ID,
  OVERLAND_TITLE,
  overlandSearchFor,
  overlandTitleParts,
} from './overlandGames';
import OverlandMap, { type CountryLook, type MapLine, type StopNumber } from './OverlandMap';
import {
  countriesLeft,
  isEarly,
  legsOf,
  legsTaken,
  lineOf,
  longerThanPerfect,
  perfectSteps,
  routeBy,
  shortestRoute,
  type Borders,
} from './routes';
import { useCountries } from './useCountries';

interface OverlandResultsProps {
  data: GameData;
  borders: Borders;
  journey: Journey;
  /** The id its results are kept under in the tab. */
  journeyId: string;
  /** False to hold the save back: it may be another player's. */
  ready: boolean;
  /** The results the player came back to, as they were kept (ADR 0052). */
  shown?: ShownJourney;
  /** Whose journey it is, if known: also while they are logged out. */
  owner: string | undefined;
  onPlayAgain: (next: JourneyLength) => void;
}

/**
 * The end of a journey (ADR 0080), like the other games' (`game/ResultsView`) but calmer: the
 * count over the best possible, or only how many were left after giving up. What cost each extra
 * country is marked in the list. Then one route at a time, on the map and in the list: the player's own, or a perfect one, which
 * can be changed step by step.
 */
function OverlandResults({
  data,
  borders,
  journey,
  journeyId,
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
  const steps = useMemo(() => perfectSteps(borders, from, to), [borders, from, to]);
  // Also one that was shown to them, or with others named that aren't on it.
  const onPerfectRoute = arrived && longerThanPerfect(journey) === 0;

  const [showing, setShowing] = useState<'mine' | 'perfect'>(line ? 'mine' : 'perfect');
  // The perfect route on the map: at first the one most like theirs, or another if theirs is one.
  const [route, setRoute] = useState(() => {
    const perfect = steps.flat();
    if (onPerfectRoute && perfect.length === steps.length) return undefined;
    const reached = reachedOf(journey);
    const liked = onPerfectRoute ? new Set(perfect.filter((id) => !reached.has(id))) : reached;
    return shortestRoute(borders, from, to, { liked });
  });
  // The one shown first is first in every step, and they keep their places when another is picked.
  const [first] = useState(route);
  const choices = steps.map((ids, i) => {
    const shownFirst = first?.[i + 1];
    return [...ids].sort((a, b) => Number(b === shownFirst) - Number(a === shownFirst));
  });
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
  /** Puts a country on the perfect route, and shows where it is. */
  const goBy = (id: string) => {
    if (!route) return;
    if (!route.includes(id)) setRoute(routeBy(borders, route, id));
    showPerfect(id);
  };
  const pickOnMap = (id: string) => {
    if (!onMine) return setPicked(id === picked ? undefined : id);
    // The number on the map is of the last time it was named.
    const index = named.findLastIndex((country) => country.id === id);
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
      legs: legsTaken(borders, journey),
      faint: !onMine,
    };
    if (!route) return [mine];
    const other: MapLine = { kind: 'perfect', legs: legsOf(route), faint: onMine };
    // The faint one under the other.
    return onMine ? [other, mine] : [mine, other];
  }, [borders, journey, route, onMine]);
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
  const frame = useMemo(
    () => [...new Set([...reachedOf(journey), ...(route ?? [])])],
    [journey, route],
  );

  const api = useOverlandResultsApi();
  const send = useCallback(async () => {
    const mine = scoreOf(journey);
    const { length, from, to } = journey;
    const named = journey.named.map(({ id }) => id);
    const bests = await api.save({
      length,
      from,
      to,
      named,
      durationMs: mine.durationMs,
      shown: shownIn(journey),
    });
    const best = journeyBestFor(bests, length);
    if (!best || !isBetterJourney(best, mine)) return undefined;
    return `Your best here is still ${scoreText(best)}.`;
  }, [api, journey]);
  const left = useMemo(
    () => (arrived ? 0 : countriesLeft(borders, journey)),
    [arrived, borders, journey],
  );
  const isPerfect = arrived && score.extra === 0;

  // They open at the top; "Play again" has the focus all the same (ADR 0005).
  const playAgainRef = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    playAgainRef.current?.focus({ preventScroll: true });
    scrollToTop();
  }, []);

  const count = countOf(journey);
  const time = formatFillClock(score.durationMs);
  const kicker = `${OVERLAND_TITLE}, ${arrived ? 'you arrived' : 'given up'}`;
  const told = arrived
    ? `${countriesText(count)}, the best possible is ${perfect}`
    : `${countriesText(left)} left`;
  const perfectLabel = steps.some((ids) => ids.length > 1) ? 'Best routes' : 'Best route';

  return (
    <section
      className={`results overland-results${onPerfectRoute ? ' overland-results--perfect' : ''}`}
      aria-labelledby="results-heading"
      style={{ '--count': named.length } as CSSProperties}
    >
      <PageTitle
        title={pageTitle(
          arrived ? countriesText(count) : 'Given up',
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
            className={arrived ? undefined : 'results-figures'}
            aria-label={`${kicker}: ${told}, in ${time}`}
          >
            {arrived ? (
              <CountBars count={count} best={perfect} />
            ) : (
              <span className="results-figure">
                <span className="results-figure-value">{left}</span>
                <span className="results-figure-label">
                  {left === 1 ? 'country left' : 'countries left'}
                </span>
              </span>
            )}
          </h2>
          <div className="overland-ends-line">
            <JourneyEnds from={from} to={to} nameOf={nameOf} />
            {/* In the heading's name already. */}
            <span className="figure" aria-hidden="true">
              {time}
            </span>
          </div>
          {isPerfect && (
            <p className="overland-stamp ink-holder">
              <Ink kind="box" seed={4} />
              <span className="ink-holder">
                <Ink kind="box" seed={9} />
                Perfect route
              </span>
            </p>
          )}
        </div>
      </div>
      <div className="results-body">
        <div className="round-map">
          {route && (
            <div className="overland-tabs" role="group" aria-label="Route on the map">
              <button
                type="button"
                className="ink-holder ink-holder--box"
                aria-pressed={onMine}
                onClick={showMine}
              >
                <Ink kind="box" seed={21} />
                Your route
              </button>
              <button
                type="button"
                className="ink-holder ink-holder--box"
                aria-pressed={!onMine}
                onClick={() => showPerfect()}
              >
                <Ink kind="box" seed={22} />
                {perfectLabel}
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
                label={`${onMine ? 'Your route' : perfectLabel} from ${nameOf(from)} to ${nameOf(to)}`}
              />
            </div>
          </DegreeFrame>
        </div>
        <div>
          {!onMine && (
            <ol className="overland-steps" aria-label={perfectLabel}>
              {choices.map((ids, i) => (
                <li key={i}>
                  <span className="overland-step-number">{i + 1}</span>
                  <span className="overland-choices">
                    {ids.map((id) => (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={route.includes(id)}
                        onClick={() => goBy(id)}
                      >
                        <FlagImage id={id} />
                        {nameOf(id)}
                      </button>
                    ))}
                  </span>
                </li>
              ))}
            </ol>
          )}
          {onMine && named.length > 0 && (
            <ol className="results-log" aria-label="Your countries">
              {named.map(({ id, ok, shown: wasShown }, i) => {
                const detour = ok && line !== undefined && !line.includes(id);
                const early = !ok && isEarly(id, reachedOf(journey), new Set(steps.flat()));
                const remarks = [
                  !ok && `Didn’t border your route${early ? ' yet' : ''}`,
                  wasShown && 'Shown to you, 1 extra',
                  detour && 'A detour',
                ].filter(Boolean);
                return (
                  <ResultsRow
                    key={i}
                    index={i}
                    correct={ok && !detour}
                    picture={<FlagImage id={id} />}
                    active={active === i}
                    selected={selected === i}
                    onActive={setPointed}
                    onSelect={select}
                  >
                    {nameOf(id)}
                    {remarks.length > 0 && (
                      <span className="results-row-answer note">{remarks.join('. ')}</span>
                    )}
                  </ResultsRow>
                );
              })}
            </ol>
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
              saved={shown?.saved}
              owner={owner}
            />
          </Glide>
        )}
        <div className="results-actions">
          <button
            ref={playAgainRef}
            type="button"
            className="button button--map"
            // Enter may still be down from the last country.
            onKeyDown={ignoreHeldEnter}
            onClick={() => onPlayAgain(length)}
          >
            Play again
          </button>
          <Link
            className="button"
            to={{ pathname: `/games/${OVERLAND_ID}`, search: overlandSearchFor(length) }}
          >
            Change length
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
