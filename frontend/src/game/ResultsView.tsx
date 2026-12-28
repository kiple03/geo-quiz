import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { Link, useLocation } from 'react-router';
import { useAtlasSearch } from '../app/atlasSearch';
import { scrollToTop } from '../app/pageScroll';
import { useAuth } from '../auth/authContext';
import type { GameData } from '../data/load';
import type { GlobeChanges } from '../data/progress';
import { bestFor, type SettingsBest } from '../data/rounds';
import CountryFlag from '../flags/CountryFlag';
import { formatClock } from '../screens/format';
import { motionEnabled } from '../settings/motion';
import PageTitle from '../ui/PageTitle';
import { pageTitle } from '../ui/titles';
import Glide from '../ui/Glide';
import ScaleBar from '../ui/ScaleBar';
import AreaCountryPicker from './areas/AreaCountryPicker';
import { areaBoardLink, AREA_WORDS } from './areas/areaGames';
import type { AnswerMethod, AnswerRecord, RoundResult } from './engine/types';
import type { GameMode } from './modes/types';
import { regionsFrame, regionsLabel } from './regions';
import GlobeChangesNote from './results/GlobeChangesNote';
import { newBest, type NewBest } from './results/newBest';
import { pointsAt } from './results/pointsAt';
import RoundMap from './results/RoundMap';
import RegionPicker from './RegionPicker';
import RoundSaveNote from './RoundSaveNote';
import { roundTitleParts } from './roundTitle';
import { keepShownResults, type ShownRound } from './shownResults';
import { ANSWER_METHOD_LABELS, leaderboardLink, roundSearchFor } from './settings';
import { useOwner } from './useOwner';
import './results/results.css';

interface ResultsViewProps {
  /** The id the round is saved under. */
  roundId: string;
  result: RoundResult;
  mode: GameMode;
  data: GameData;
  /** The player's bests as the round started; null when logged out or not loaded. */
  bests: readonly SettingsBest[] | null;
  /**
   * Whether reading the bests is over. The round is saved only then, so the bests are
   * never read after its own save (a kept round's results show as the player logs in).
   */
  bestsSettled: boolean;
  /** Whose round it is, if known: also when their login ended. */
  owner?: string;
  /** Results the player came back to, as they were kept (ADR 0052). */
  shown?: ShownRound;
  /**
   * A new round with these settings, in the regions picked for it; on counties or states (ADR
   * 0069), of the one country picked (`AreaCountry`).
   */
  onPlayAgain: (regions: readonly string[]) => void;
}

/** What a wrong answer was, after "You clicked", "You picked" or "You typed". */
const ANSWER_VERBS: Record<AnswerMethod, string> = {
  click: 'You clicked',
  pick: 'You picked',
  type: 'You typed',
};

/**
 * End of a round (ADR 0018, Results: map and log): the score and the time as the title,
 * the round's scale bar, a map of the round beside a numbered log of every question
 * (each picks out the other), "New best" once the round is saved and beats the player's
 * best, the save note, and the way on. "Play again" gets the focus at once; the replay
 * never holds anything up.
 */
function ResultsView({
  roundId,
  result,
  mode,
  data,
  bests,
  bestsSettled,
  owner: leftBy,
  shown,
  onPlayAgain,
}: ResultsViewProps) {
  const { state } = useAuth();
  // The question pointed at or focused, and the one selected by a click or tap, which
  // stays picked out; pointing at another shows that one meanwhile.
  const [pointed, setActive] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const active = pointed ?? selected;
  const logRef = useRef<HTMLOListElement>(null);
  const toggle = (index: number | null) => setSelected((old) => (index === old ? null : index));
  const selectOnMap = (index: number | null) => {
    toggle(index);
    if (index === null || index === selected) return;
    // Its row may be off the screen, on a phone or with a long log.
    logRef.current?.children[index]?.scrollIntoView?.({
      block: 'nearest',
      behavior: motionEnabled() ? 'smooth' : 'auto',
    });
  };
  // When the results showed, and how long after that the round was saved (s), so the
  // cartouche presses in at the end of the replay, not a replay's length after a slow save.
  const [shownAt] = useState(() => performance.now());
  const [savedAfter, setSavedAfter] = useState<number | null>(shown?.saved ? 0 : null);
  // What the round changed on the player's globe (ADR 0057), known once it is saved.
  const [globe, setGlobe] = useState<GlobeChanges | null>(shown?.saved?.globe ?? null);
  const onSaved = useCallback(
    (changes: GlobeChanges | null) => {
      setSavedAfter((performance.now() - shownAt) / 1000);
      setGlobe(changes);
    },
    [shownAt],
  );
  const saved = savedAfter !== null;
  const { config } = result;
  // Where the next round is (ADR 0051): this one's regions until another is picked.
  const [nextRegions, setNextRegions] = useState(config.regions);
  const area = data.areas?.country;
  const [nextCountry, setNextCountry] = useState(area);
  // The round's board (ADR 0014), unless it's on none (several regions) or the API
  // can't be reached.
  const apiReachable = state.status === 'anonymous' || state.status === 'user';
  const board = !apiReachable
    ? undefined
    : area
      ? areaBoardLink(area)
      : leaderboardLink(mode.id, config.answerMethod, config.regions, config.territories);
  const time = formatClock(result.durationMs, { tenths: true });
  const region = area
    ? AREA_WORDS[area].label
    : (regionsLabel(config.regions) ?? 'the whole world');
  // Only a best that is on record: once this round is saved.
  const before = shown?.saved ? shown.before : bests ? bestFor(bests, config) : undefined;
  const best = saved ? newBest(roundId, result, before) : null;
  // Back on this page, the results show again (ADR 0052).
  const { key: entry } = useLocation();
  const owner = useOwner(leftBy);
  useEffect(() => {
    keepShownResults({ kind: 'round', entry, id: roundId, result, owner, before });
  }, [entry, roundId, result, owner, before]);
  const world = data.datasets.world;
  const hintId = useId();
  // One frame per round, so the map isn't worked out again on each hover.
  const frame = useMemo(() => regionsFrame(config.regions), [config.regions]);
  const count = result.answers.length;
  const atlasSearch = useAtlasSearch();
  // The results open at the top, on the score and the map. "Play again", at the end, has
  // the focus all the same, for keyboard and screen-reader players (ADR 0005).
  const playAgainRef = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    playAgainRef.current?.focus({ preventScroll: true });
    scrollToTop();
  }, []);

  return (
    <section
      className="results"
      aria-labelledby="results-heading"
      style={{ '--count': count } as CSSProperties}
    >
      {/* The score first, over the game page's title (ADR 0031). */}
      <PageTitle
        title={pageTitle(`${result.score} of ${result.total}`, ...roundTitleParts(mode, config))}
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
            aria-label={`Round complete: ${result.score} of ${result.total} right in ${time}`}
          >
            <span className="results-figure">
              <span className="results-figure-value">{result.score}</span>
              <span className="results-figure-label">of {result.total} right</span>
            </span>
            <span className="results-figure">
              <span className="results-figure-value">{time}</span>
              <span className="results-figure-label">time</span>
            </span>
          </h2>
          <p className="results-meta note">
            <strong>{mode.title}</strong>, {region}
            {!area && `, by ${ANSWER_METHOD_LABELS[config.answerMethod].toLowerCase()}`}
          </p>
        </div>
        {/* Always there, so screen readers hear the cartouche when it appears. */}
        <div className="results-best-slot" aria-live="polite">
          {best && <BestCartouche best={best} savedAfter={savedAfter ?? 0} />}
        </div>
      </div>
      <ScaleBar
        className="results-scale"
        segments={result.answers.map((record) => (record.correct ? 'right' : 'wrong'))}
      />
      <Glide className="results-globe-slot">
        {globe && <GlobeChangesNote changes={globe} regions={config.regions} data={data} />}
      </Glide>
      <div className="results-body">
        {world && (
          <RoundMap
            data={data}
            world={world}
            frame={frame}
            answers={result.answers}
            active={active}
            onActive={setActive}
            onSelect={selectOnMap}
          />
        )}
        <p id={hintId} className="visually-hidden">
          Focus a question to find it on the map, Enter keeps it marked there.
        </p>
        <ol
          ref={logRef}
          className="results-log"
          aria-label="Every question"
          aria-describedby={hintId}
        >
          {result.answers.map((record, i) => (
            <LogRow
              key={i}
              index={i}
              record={record}
              mode={mode}
              data={data}
              method={config.answerMethod}
              active={active === i}
              selected={selected === i}
              onActive={setActive}
              onSelect={toggle}
            />
          ))}
        </ol>
      </div>
      <div className="results-foot">
        {/* Its text changes once the server has answered. */}
        <Glide>
          <RoundSaveNote
            roundId={roundId}
            result={result}
            ready={bestsSettled}
            onSaved={onSaved}
            saved={shown?.saved}
            owner={owner}
          />
        </Glide>
        {nextCountry ? (
          <AreaCountryPicker
            legend="Country for the next round"
            country={nextCountry}
            onChoose={setNextCountry}
            className="results-regions"
          />
        ) : (
          <RegionPicker
            legend="Region for the next round"
            regions={nextRegions}
            onChoose={setNextRegions}
            className="results-regions"
          />
        )}
        <div className="results-actions">
          <button
            ref={playAgainRef}
            type="button"
            className="button button--map"
            onClick={() => onPlayAgain(nextCountry ? [nextCountry] : nextRegions)}
          >
            Play again
          </button>
          {/* Back to the home page with the region picked above chosen. */}
          <Link
            to={{
              pathname: '/',
              search: area
                ? atlasSearch
                : roundSearchFor({ regions: nextRegions, territories: config.territories }),
            }}
            className="button"
          >
            Back to the atlas
          </Link>
          {board && (
            <Link to={board} className="button">
              Leaderboard
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}

/** "New best time, 2.4 s faster than 0:43.7", or "New best" with the old score. */
function BestCartouche({ best, savedAfter }: { best: NewBest; savedAfter: number }) {
  const { previous } = best;
  return (
    <p className="results-best" style={{ '--saved-after': `${savedAfter}s` } as CSSProperties}>
      <strong className="results-best-title">
        {best.kind === 'time' ? 'New best time' : 'New best'}
      </strong>{' '}
      <span className="results-best-detail">
        {best.kind === 'time'
          ? `${(best.tenthsFaster / 10).toFixed(1)} s faster than ${formatClock(
              previous.durationMs,
              { tenths: true },
            )}`
          : `Your best was ${previous.score} of ${previous.total}`}
      </span>
    </p>
  );
}

interface LogRowProps {
  index: number;
  record: AnswerRecord;
  mode: GameMode;
  data: GameData;
  method: AnswerMethod;
  active: boolean;
  selected: boolean;
  onActive: (index: number | null) => void;
  onSelect: (index: number) => void;
}

/**
 * One question in the log: its number (as on the map), flag, what was asked and, for a
 * wrong answer, what the player answered, struck through. Pointing at it or tabbing to
 * it picks out its country on the map; a click, or Enter or Space, selects it, so it stays
 * picked out until it is clicked again.
 */
function LogRow({
  index,
  record,
  mode,
  data,
  method,
  active,
  selected,
  onActive,
  onSelect,
}: LogRowProps) {
  const { question, answer, typed, correct } = record;
  const pressed = useRef(false);
  return (
    <li
      className={`results-row results-row--${correct ? 'right' : 'wrong'}${active ? ' results-row--on' : ''}`}
      // Focusable, so keyboard players can pick out its country too.
      tabIndex={0}
      style={{ '--i': index } as CSSProperties}
      aria-current={selected || undefined}
      onPointerEnter={(e) => pointsAt(e) && onActive(index)}
      onPointerLeave={() => onActive(null)}
      // Not the focus a click or tap gives: the click selects, and a second one undoes it.
      onMouseDown={() => (pressed.current = true)}
      onFocus={() => {
        if (!pressed.current) onActive(index);
        pressed.current = false;
      }}
      onBlur={() => {
        pressed.current = false; // a press that never became a click, e.g. a right-click
        onActive(null);
      }}
      onClick={() => {
        pressed.current = false; // no focus came: the row had it already
        onSelect(index);
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault(); // Space would scroll the page
        if (!e.repeat) onSelect(index);
      }}
    >
      <span className="results-row-number">{index + 1}</span>
      {/* The round is over, so flags give nothing away (ADR 0008). */}
      <span className="results-row-flag">
        {mode.LogPicture ? (
          <mode.LogPicture data={data} id={question.targetId} />
        ) : (
          <CountryFlag data={data} id={question.targetId} />
        )}
      </span>
      <span className="results-row-question">
        {mode.describeQuestion(question, data)}
        {!correct && (
          <span className="results-row-answer note">
            {ANSWER_VERBS[method]}{' '}
            <s>
              {typed !== undefined ? (
                // What was typed, as typed (ADR 0022): also when it named no country.
                `“${typed}”`
              ) : (
                <>
                  <CountryFlag data={data} id={answer} />
                  {mode.describeAnswer(answer, data)}
                </>
              )}
            </s>
          </span>
        )}
      </span>
      <span className="results-row-mark" aria-hidden="true">
        {correct ? '✓' : '✗'}
      </span>
      <span className="visually-hidden">{correct ? ', right' : ', wrong'}</span>
    </li>
  );
}

export default ResultsView;
