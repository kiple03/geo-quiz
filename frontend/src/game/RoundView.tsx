import { useEffect, useReducer, useRef, useState } from 'react';
import { Link } from 'react-router';
import type { GameData } from '../data/load';
import {
  currentQuestion,
  lastAnswer,
  roundReducer,
  roundResult,
  score,
  startRound,
} from './engine/round';
import { randomUuid } from './engine/random';
import type { Question, RoundConfig } from './engine/types';
import type { GameMode } from './modes/types';
import { clearPendingRound, pendingRoundFor } from './pendingRound';
import ResultsView from './ResultsView';
import { roundSearchFor } from './settings';
import { createRoundQuestions } from './setup';
import ScaleBar, { type ScaleSegment } from '../ui/ScaleBar';
import { TYPED_MAX_LENGTH } from './typing/typedKey';

interface RoundViewProps {
  mode: GameMode;
  data: GameData;
  config: RoundConfig;
  /**
   * The player who just logged in to save a round kept for these settings
   * (`pendingRound`): its results are shown, and saved, instead of a new round.
   */
  resumeFor?: string;
  onPlayAgain: () => void;
}

/**
 * Runs one round of any mode: progress, score and "Next" are shared here; the mode's
 * `Play` component renders the question itself. Mount it with a new `key` to start a
 * new round.
 */
function RoundView({ resumeFor, onPlayAgain, ...props }: RoundViewProps) {
  // Read once per mount, like the questions of a new round.
  const [kept] = useState(() =>
    resumeFor === undefined ? undefined : pendingRoundFor(props.config, resumeFor),
  );
  // "Play again" moves on from this round, so it no longer waits to be saved.
  const playAgain = (roundId: string) => () => {
    clearPendingRound(roundId);
    onPlayAgain();
  };

  if (kept) {
    return (
      <ResultsView
        roundId={kept.roundId}
        result={kept.result}
        mode={props.mode}
        data={props.data}
        onPlayAgain={playAgain(kept.roundId)}
      />
    );
  }
  return <NewRound {...props} playAgain={playAgain} />;
}

interface NewRoundProps extends Omit<RoundViewProps, 'resumeFor' | 'onPlayAgain'> {
  playAgain: (roundId: string) => () => void;
}

function NewRound(props: NewRoundProps) {
  const { mode, data, config } = props;
  // A new round means the player moved on: a round still kept for saving is dropped,
  // so it can't come back later (e.g. after a reload or the next login).
  useEffect(() => clearPendingRound(), []);
  // Picked once per mount; a new round is a new mount (see GameScreen).
  const [questions] = useState(() => createRoundQuestions(mode, data, config));
  useEffect(() => {
    mode.preload?.(questions, data);
  }, [mode, questions, data]);

  if (questions.length === 0) {
    return (
      <div className="round-empty" role="alert">
        <p>No questions match these settings. Try a different region or game.</p>
        <Link
          to={{ pathname: '/', search: roundSearchFor({ regions: config.regions }) }}
          className="button"
        >
          Back to menu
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
  questions,
}: NewRoundProps & { questions: readonly Question[] }) {
  const [state, dispatch] = useReducer(roundReducer, undefined, () =>
    startRound(config, questions, Date.now()),
  );
  // The id the round is saved under (ADR 0012): made once, so saving it again (a retry,
  // StrictMode) never stores it twice. "Play again" mounts a new round with a new id.
  const [roundId] = useState(randomUuid);

  const feedback = lastAnswer(state);

  // When a new question starts, put focus where the player answers (the element the
  // mode marks with `data-autofocus`, else the round itself), so keyboard and
  // screen-reader players can go on (ADR 0005). Only if focus was lost, e.g. because
  // auto-advance removed the focused "Next" button, or is still inside the round:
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
    // No scrolling to the target: on a phone the tall map would push the prompt off
    // screen. Instead bring the top of the round back, if "Next" (under the map) had
    // scrolled it away, so the player sees what to find.
    target.focus({ preventScroll: true });
    round
      .querySelector('.round-progress')
      ?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [questionIndex]);

  // A correct answer moves on by itself after a short pause; a wrong one waits for
  // "Next" so the player can study the map. Clicking "Next" early cancels the timer.
  const autoAdvanceMs = feedback?.correct ? config.autoAdvanceMs : null;
  useEffect(() => {
    if (autoAdvanceMs === null) return;
    const timer = setTimeout(() => dispatch({ type: 'next', now: Date.now() }), autoAdvanceMs);
    return () => clearTimeout(timer);
  }, [autoAdvanceMs, state.answers.length]);

  const result = roundResult(state);
  if (result) {
    return (
      <ResultsView
        roundId={roundId}
        result={result}
        mode={mode}
        data={data}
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
    const typed = text.slice(0, TYPED_MAX_LENGTH);
    answer(mode.matchTyped?.(typed, question, data) ?? '', typed);
  };

  return (
    <div className="round" ref={roundRef} tabIndex={-1}>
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
        feedback={feedback}
        onAnswer={answer}
        onTypedAnswer={answerTyped}
      />
      {/* Under the question, beside the map's feedback (game.css). */}
      <div className="round-next">
        {feedback && (
          <button
            type="button"
            className="button button--primary"
            onClick={() => dispatch({ type: 'next', now: Date.now() })}
            autoFocus
          >
            {isLast ? 'See results' : 'Next question'}
          </button>
        )}
      </div>
    </div>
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
