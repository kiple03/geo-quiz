import { useEffect, useReducer, useRef, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import { useAuth } from '../auth/authContext';
import type { GameData } from '../data/load';
import { resumeRound, roundReducer, roundResult, startRound } from './engine/round';
import { randomUuid } from './engine/random';
import type { Question, RoundConfig } from './engine/types';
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
import ResultsView from './ResultsView';
import RoundQuestion from './RoundQuestion';
import { gameIdOf, roundSearchFor } from './settings';
import { createRoundQuestions } from './setup';
import { dropShownResults, shownRoundAt } from './shownResults';
import { useOwner, useOwnerLeft } from './useOwner';
import { canGoOnWith } from './useWaitingRound';
import type { SettingsBest } from '../data/rounds';
import { usePlayerBestsState } from './usePlayerBests';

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
        owner={shown?.owner ?? kept?.owner}
        mode={props.mode}
        data={props.data}
        bests={bests}
        bestsSettled={bestsSettled}
        onPlayAgain={playAgain(finished.roundId)}
      />
    );
  }
  const roundProps = { ...props, bests, bestsSettled, playAgain };
  if (playing) {
    return <ActiveRound {...roundProps} questions={playing.state.questions} resumed={playing} />;
  }
  return <NewRound {...roundProps} />;
}

/** The round the player left with these settings, if it can still be gone on with. */
function resumableRound(
  config: RoundConfig,
  username: string | undefined,
  data: GameData,
): PlayingRound | undefined {
  const playing = playingRoundFor(config, username);
  return playing && canGoOnWith(playing, data) ? playing : undefined;
}

interface NewRoundProps extends Omit<RoundViewProps, 'resumeFor' | 'onPlayAgain'> {
  playAgain: (roundId: string) => (regions: readonly string[]) => void;
  bests: readonly SettingsBest[] | null;
  bestsSettled: boolean;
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
  // logs in mid-round takes it over, one whose login ends still has it. Once finished, it is
  // no longer kept as a round to go on with (a logged-out player's results are kept by
  // RoundSaveNote, whose effect runs first).
  const owner = useOwner(resumed?.owner);
  useEffect(() => {
    if (state.phase === 'finished') clearPlayingRound(roundId);
    else keepPlayingRound(roundId, state, owner);
  }, [roundId, state, owner]);

  // Leaving while a question is asked stops its clock (ADR 0029): the time is noted for
  // the next visit. Leaving is this round going off screen (another page) or the page
  // itself going (a reload, closing the tab); hiding the tab is not. A page the browser
  // brings back from its cache goes on here, with the time away left out. A hidden tab
  // notes the time too, in case the browser discards it (a phone does, without
  // `pagehide`): then the reload leaves out the time from hiding. Shown again, it goes on
  // counting as before, and the note is taken back.
  const latest = useRef({ state, owner });
  useEffect(() => {
    latest.current = { state, owner };
  });
  useEffect(() => {
    let leftAt: number | undefined;
    const leave = () => {
      if (latest.current.state.phase !== 'asking') return;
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
        if (latest.current.state.phase === 'asking') markRoundLeft(roundId, Date.now());
      } else {
        keepPlayingRound(roundId, latest.current.state, latest.current.owner);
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

  const ownerLeft = useOwnerLeft(owner);
  const result = roundResult(state);
  if (result) {
    return (
      <ResultsView
        roundId={roundId}
        result={result}
        owner={owner}
        mode={mode}
        data={data}
        bests={bests}
        bestsSettled={bestsSettled}
        onPlayAgain={playAgain(roundId)}
      />
    );
  }

  if (ownerLeft) {
    const start = { pathname: `/games/${gameIdOf(mode.id)}`, search: roundSearchFor(config) };
    return <Navigate to={start} replace />;
  }
  return (
    <RoundQuestion
      state={state}
      dispatch={dispatch}
      mode={mode}
      data={data}
      config={config}
      firstShown={state.current === firstShown}
      finishLabel="See results"
    />
  );
}

export default RoundView;
