import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { useAuth } from '../auth/authContext';
import { countryName, type GameData } from '../data/load';
import {
  currentQuestion,
  lastAnswer,
  resumeRound,
  roundReducer,
  roundResult,
  score,
  startRound,
} from './engine/round';
import { randomUuid } from './engine/random';
import type { AnswerRecord, Question, RoundConfig } from './engine/types';
import InsetMap, { type PastAnswer } from './inset/InsetMap';
import type { GameMode } from './modes/types';
import {
  clearPendingRound,
  clearPlayingRound,
  keepPlayingRound,
  markRoundLeft,
  pendingRoundFor,
  playingRoundFor,
  type PlayingRound,
} from './pendingRound';
import { regionsFrame, regionsLabel } from './regions';
import { centreFor } from './start/globeDrawing';
import ResultsView from './ResultsView';
import { roundSearchFor } from './settings';
import { createRoundQuestions } from './setup';
import { dropShownResults, shownRoundAt } from './shownResults';
import { focusInPlace } from '../ui/focusInPlace';
import ScaleBar, { type ScaleSegment } from '../ui/ScaleBar';
import type { SettingsBest } from '../data/rounds';
import { usePlayerBestsState } from './usePlayerBests';
import { typedCapitalIndex } from './typing/names';
import { clipTyped } from './typing/typedKey';

interface RoundViewProps {
  mode: GameMode;
  data: GameData;
  config: RoundConfig;
  /**
   * The player who just logged in to save a round kept for these settings
   * (`pendingRound`): its results are shown, and saved, instead of a new round.
   */
  resumeFor?: string;
  /** A new round in these regions, picked on the results (ADR 0051). */
  onPlayAgain: (regions: readonly string[]) => void;
}

/**
 * Runs one round of any mode: progress, score and "Next" are shared here; the mode's
 * `Play` component renders the question itself. Mount it with a new `key` to start a
 * new round; a round the player left with these settings goes on instead (ADR 0029).
 */
function RoundView({ resumeFor, onPlayAgain, ...props }: RoundViewProps) {
  const { state: auth } = useAuth();
  const username = auth.status === 'user' ? auth.user.username : undefined;
  // Read once per mount, like the questions of a new round.
  const [kept] = useState(() =>
    resumeFor === undefined ? undefined : pendingRoundFor(props.config, resumeFor),
  );
  // Back on finished results (or a reload): they show again (ADR 0052).
  const { key: entry } = useLocation();
  const [shown, setShown] = useState(() =>
    kept ? undefined : shownRoundAt(entry, props.config, username),
  );
  const [playing, setPlaying] = useState(() =>
    kept || shown ? undefined : resumableRound(props.config, username, props.data),
  );
  // The round went on before it was known who is logged in (a slow server, see
  // AuthProvider), and it is someone else: they get a new round. Logging in on purpose
  // is another page, so it never ends a round here.
  if (
    playing?.owner !== undefined &&
    username !== undefined &&
    playing.owner.toLowerCase() !== username.toLowerCase()
  ) {
    setPlaying(undefined);
  }
  // The same for results shown again: they are never saved for someone else.
  if (
    shown?.owner !== undefined &&
    username !== undefined &&
    shown.owner.toLowerCase() !== username.toLowerCase()
  ) {
    setShown(undefined);
  }
  // The player's bests as the round starts (a new round is a new mount), so the results
  // can say whether it beat them before its own save shows up there.
  const { bests, settled: bestsSettled } = usePlayerBestsState();
  // "Play again" moves on from this round, so it no longer waits to be saved.
  const playAgain = (roundId: string) => (regions: readonly string[]) => {
    clearPendingRound(roundId);
    dropShownResults();
    onPlayAgain(regions);
  };

  const finished = kept ?? (shown && { roundId: shown.id, result: shown.result });
  if (finished) {
    return (
      <ResultsView
        roundId={finished.roundId}
        result={finished.result}
        shown={shown}
        mode={props.mode}
        data={props.data}
        bests={bests}
        bestsSettled={bestsSettled}
        onPlayAgain={playAgain(finished.roundId)}
      />
    );
  }
  const roundProps = { ...props, bests, bestsSettled, playAgain, username };
  if (playing) {
    return <ActiveRound {...roundProps} questions={playing.state.questions} resumed={playing} />;
  }
  return <NewRound {...roundProps} />;
}

/**
 * The round the player left with these settings, if every country it asks about or was
 * answered with is still in the data (a new dataset may have dropped one, and the server
 * would refuse the round).
 */
function resumableRound(
  config: RoundConfig,
  username: string | undefined,
  data: GameData,
): PlayingRound | undefined {
  const playing = playingRoundFor(config, username);
  if (!playing) return undefined;
  const known = (id: string) => data.countriesById.has(id);
  const { questions, answers } = playing.state;
  const valid =
    questions.every((q) => known(q.targetId) && (q.options ?? []).every(known)) &&
    answers.every(({ answer }) => answer === '' || known(answer));
  return valid ? playing : undefined;
}

interface NewRoundProps extends Omit<RoundViewProps, 'resumeFor' | 'onPlayAgain'> {
  playAgain: (roundId: string) => (regions: readonly string[]) => void;
  bests: readonly SettingsBest[] | null;
  bestsSettled: boolean;
  /** The logged-in player, who the kept round belongs to. */
  username: string | undefined;
}

function NewRound(props: NewRoundProps) {
  const { mode, data, config } = props;
  // Picked once per mount; a new round is a new mount (see GameScreen).
  const [questions] = useState(() => createRoundQuestions(mode, data, config));
  // A new round means the player moved on: a round still kept (for saving, or left
  // unfinished) is dropped, so it can't come back later. A round that starts replaces
  // it in the slot itself (ActiveRound); one with no questions clears it here.
  const empty = questions.length === 0;
  useEffect(() => {
    if (empty) clearPendingRound();
  }, [empty]);

  if (questions.length === 0) {
    return (
      <div className="round-empty" role="alert">
        <p>No questions match these settings. Try a different region or game.</p>
        <Link
          to={{
            pathname: '/',
            search: roundSearchFor({ regions: config.regions, territories: config.territories }),
          }}
          className="button"
        >
          Back to the atlas
        </Link>
      </div>
    );
  }
  return <ActiveRound {...props} questions={questions} />;
}

function ActiveRound({
  mode,
  data,
  config,
  playAgain,
  bests,
  bestsSettled,
  username,
  questions,
  resumed,
}: NewRoundProps & { questions: readonly Question[]; resumed?: PlayingRound }) {
  const [state, dispatch] = useReducer(roundReducer, undefined, () => {
    if (!resumed) return startRound(config, questions, Date.now());
    // Today's config: the same settings, but speedrun as the player has it now.
    const kept = { ...resumed.state, config };
    return resumed.leftAt === undefined ? kept : resumeRound(kept, resumed.leftAt, Date.now());
  });
  // The id the round is saved under (ADR 0012): made once, so saving it again (a retry,
  // StrictMode) never stores it twice. "Play again" mounts a new round with a new id, and
  // so does a round the player comes back to (ADR 0029): it was never saved, and a
  // duplicated tab (which copies the kept round) must not finish it under the same id.
  const [roundId] = useState(randomUuid);
  // The question shown when this round came on screen: a map starts on the round's
  // area there, not where the last map was (PlayProps.firstShown).
  const [firstShown] = useState(() => state.current);
  useEffect(() => {
    mode.preload?.(questions, data);
  }, [mode, questions, data]);

  // The last results are history once another round is on screen (ADR 0052).
  useEffect(() => dropShownResults(), []);

  // The round is kept in this tab after every change (ADR 0029), so a player who leaves
  // comes back to it. Its player is whoever was last logged in while playing it: one who
  // logs in mid-round takes it over, one who logs out still has it. Once finished, it is
  // no longer kept as a round to go on with (a logged-out player's results are kept by
  // RoundSaveNote, whose effect runs first).
  const owner = useRef(resumed?.owner);
  useEffect(() => {
    if (username !== undefined) owner.current = username;
    if (state.phase === 'finished') clearPlayingRound(roundId);
    else keepPlayingRound(roundId, state, owner.current);
  }, [roundId, state, username]);

  // Leaving while a question is asked stops its clock (ADR 0029): the time is noted for
  // the next visit. Leaving is this round going off screen (another page) or the page
  // itself going (a reload, closing the tab); hiding the tab is not. A page the browser
  // brings back from its cache goes on here, with the time away left out. A hidden tab
  // notes the time too, in case the browser discards it (a phone does, without
  // `pagehide`): then the reload leaves out the time from hiding. Shown again, it goes on
  // counting as before, and the note is taken back.
  const latest = useRef(state);
  useEffect(() => {
    latest.current = state;
  });
  useEffect(() => {
    let leftAt: number | undefined;
    const leave = () => {
      if (latest.current.phase !== 'asking') return;
      leftAt = Date.now();
      markRoundLeft(roundId, leftAt);
    };
    const back = (event: PageTransitionEvent) => {
      if (!event.persisted || leftAt === undefined) return;
      dispatch({ type: 'resume', leftAt, now: Date.now() });
      leftAt = undefined;
    };
    const hide = () => {
      if (document.visibilityState === 'hidden') {
        if (latest.current.phase === 'asking') markRoundLeft(roundId, Date.now());
      } else {
        keepPlayingRound(roundId, latest.current, owner.current);
      }
    };
    window.addEventListener('pagehide', leave);
    window.addEventListener('pageshow', back);
    document.addEventListener('visibilitychange', hide);
    return () => {
      window.removeEventListener('pagehide', leave);
      window.removeEventListener('pageshow', back);
      document.removeEventListener('visibilitychange', hide);
      leave();
    };
  }, [roundId]);

  const feedback = lastAnswer(state);

  // When a new question starts, put focus where the player answers (the element the
  // mode marks with `data-autofocus`, else the round itself), so keyboard and
  // screen-reader players can go on (ADR 0005). Only if focus was lost, e.g. with the
  // focused "Next" button, or is still inside the round:
  // focus the player moved elsewhere (e.g. to the header) is left alone.
  const roundRef = useRef<HTMLDivElement>(null);
  const questionIndex = state.current;
  useEffect(() => {
    const round = roundRef.current;
    if (!round) return;
    const active = document.activeElement;
    const lost = !active || active === document.body;
    if (!lost && !round.contains(active)) return;
    const target = round.querySelector<HTMLElement | SVGElement>('[data-autofocus]') ?? round;
    // No scrolling to the target. The round fits on the screen (ADR 0036), so normally
    // nothing moves; where it can't (very large text), or the player scrolled to the
    // footer, the top of the round is brought back, so they see what to find.
    target.focus({ preventScroll: true });
    round.querySelector('.round-scale')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [questionIndex]);

  // Every answer waits for "Next", so the player can study the map; a round set up
  // with `autoAdvanceMs` moves on by itself after a right one ("Next" early cancels it).
  // Taking hold of the map beside the question keeps it too (ADR 0038): `held` is the
  // question it was done on.
  const [held, setHeld] = useState<number>();
  const autoAdvanceMs = feedback?.correct && held !== state.current ? config.autoAdvanceMs : null;
  useEffect(() => {
    if (autoAdvanceMs === null) return;
    const timer = setTimeout(() => dispatch({ type: 'next', now: Date.now() }), autoAdvanceMs);
    return () => clearTimeout(timer);
  }, [autoAdvanceMs, state.answers.length]);

  const { answers, questions: asked, current } = state;
  const past = useMemo(
    () => answers.slice(0, current).map(({ correct }, i) => ({ id: asked[i].targetId, correct })),
    [answers, asked, current],
  );

  const result = roundResult(state);
  if (result) {
    return (
      <ResultsView
        roundId={roundId}
        result={result}
        mode={mode}
        data={data}
        bests={bests}
        bestsSettled={bestsSettled}
        onPlayAgain={playAgain(roundId)}
      />
    );
  }

  const question = currentQuestion(state);
  if (!question) return null;
  const isLast = state.current + 1 === state.questions.length;
  const Play = mode.Play;

  const answer = (value: string, typed?: string) =>
    dispatch({
      type: 'answer',
      answer: value,
      typed,
      correct: mode.isCorrect(question, value, data),
      now: Date.now(),
    });
  // A typed answer is the country the text names, by the mode's rule (ADR 0022).
  const answerTyped = (text: string) => {
    const typed = clipTyped(text);
    answer(mode.matchTyped?.(typed, question, data) ?? '', typed);
  };

  return (
    <div className={mode.inset ? 'round round--inset' : 'round'} ref={roundRef} tabIndex={-1}>
      <div className="round-progress">
        <div className="round-scale">
          {/* One segment per question: answered ones show right/wrong, the current one
              is outlined. "Question N of M" and the score say the same in text. */}
          <ScaleBar
            className="round-scale-bar"
            segments={state.questions.map((_, i): ScaleSegment => {
              const answered = state.answers[i];
              if (answered) return answered.correct ? 'right' : 'wrong';
              return i === state.current ? 'current' : 'upcoming';
            })}
          />
          <ScaleLabels count={state.questions.length} />
        </div>
        <p className="round-count note">
          Question {state.current + 1} of {state.questions.length}
          <span className="round-score visually-hidden">
            {' '}
            Score: <strong>{score(state)}</strong>
          </span>
        </p>
      </div>
      <Play
        // A fresh instance per question, so state inside a mode (typed text, a chosen
        // option) never carries over to the next question.
        key={state.current}
        data={data}
        config={config}
        question={question}
        history={state.answers.slice(0, state.current)}
        firstShown={state.current === firstShown}
        feedback={feedback}
        onAnswer={answer}
        onTypedAnswer={answerTyped}
        onWaited={(from) => dispatch({ type: 'resume', leftAt: from, now: Date.now() })}
      />
      {/* Under the question, beside the map's feedback (game.css). */}
      <div className="round-next">
        {feedback && (
          <NextButton onClick={() => dispatch({ type: 'next', now: Date.now() })}>
            {isLast ? 'See results' : 'Next question'}
          </NextButton>
        )}
      </div>
      {/* Outside Play, so it lasts from question to question and can glide back. */}
      {mode.inset && (
        <RoundInset
          kind={mode.inset}
          data={data}
          config={config}
          question={question}
          feedback={feedback}
          past={past}
          onExplore={() => setHeld(state.current)}
        />
      )}
    </div>
  );
}

/**
 * "Next question", focused as it appears, so Enter goes on and screen readers find it
 * (ADR 0005), without moving the page (not `autoFocus`, which scrolls).
 */
function NextButton({ onClick, children }: { onClick: () => void; children: string }) {
  const ref = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => focusInPlace(ref.current), []);
  return (
    <button ref={ref} type="button" className="button button--primary" onClick={onClick}>
      {children}
    </button>
  );
}

interface RoundInsetProps {
  kind: 'country' | 'capital';
  data: GameData;
  config: RoundConfig;
  question: Question;
  feedback: AnswerRecord | undefined;
  past: readonly PastAnswer[];
  onExplore: () => void;
}

/** The map beside the current question (ADR 0038), with its caption. */
function RoundInset({ kind, data, config, question, feedback, past, onExplore }: RoundInsetProps) {
  const frame = useMemo(() => regionsFrame(config.regions), [config.regions]);
  const centre = useMemo(() => centreFor(config.regions), [config.regions]);
  const world = data.datasets.world;
  if (!world) return null;
  const country = data.countriesById.get(question.targetId);
  const name = countryName(data, question.targetId);
  // The one the player typed, if the country has several: a right "La Paz" marks La Paz.
  const typed = feedback?.correct ? feedback.typed : undefined;
  const typedIndex = country && typed !== undefined ? typedCapitalIndex(country, typed) : -1;
  const capitalIndex = Math.max(0, typedIndex);
  const capitalName = country?.capitals[capitalIndex];
  const capitalAt = country?.capitalPositions[capitalIndex];
  const capital =
    kind === 'capital' && capitalName && capitalAt
      ? { name: capitalName, lonLat: capitalAt }
      : undefined;
  let caption = regionsLabel(config.regions) ?? 'The world';
  if (feedback) {
    if (capital) caption = `${capital.name}, capital of ${name}`;
    else caption = country?.subregion ? `${name}, ${country.subregion}` : name;
  }
  return (
    <InsetMap
      world={world}
      frame={frame}
      centre={centre}
      targetId={question.targetId}
      answer={feedback ? (feedback.correct ? 'right' : 'wrong') : undefined}
      // '' when a typed answer named no country.
      pickedId={feedback && !feedback.correct && feedback.answer ? feedback.answer : undefined}
      // Speedrun moves on before the globe has turned (ADR 0038).
      quick={feedback?.correct === true && config.autoAdvanceMs !== null}
      past={past}
      capital={capital}
      caption={caption}
      onExplore={onExplore}
    />
  );
}

/** A scale bar's figures: 0, the middle (when it is whole) and the end. Decoration. */
function ScaleLabels({ count }: { count: number }) {
  const marks = count % 2 === 0 && count > 2 ? [0, count / 2, count] : [0, count];
  return (
    <div className="round-scale-labels" aria-hidden="true">
      {marks.map((n) => (
        <span key={n}>{n}</span>
      ))}
    </div>
  );
}

export default RoundView;
