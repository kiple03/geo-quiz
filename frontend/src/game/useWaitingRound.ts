import { useAuth } from '../auth/authContext';
import type { ScaleSegment } from '../ui/ScaleBar';
import { waitingRound, type PlayingRound } from './pendingRound';

/**
 * The round this tab's player left unfinished (ADR 0029), for the start screens and the
 * home page to offer; undefined when there is none, or it is someone else's. A round
 * with a known player waits for the session, like the play page (`GameScreen`), so it is
 * never offered to someone else meanwhile. Read on every render: the slot is small, and
 * it only changes on the play page.
 */
export function useWaitingRound(): PlayingRound | undefined {
  const { state } = useAuth();
  const round = waitingRound(state.status === 'user' ? state.user.username : undefined);
  if (state.status === 'loading' && round?.owner !== undefined) return undefined;
  return round;
}

/** Where a waiting round stands: the question it is at, how many, how many right. */
export function roundProgress({ state }: PlayingRound) {
  const segments = state.questions.map((_, i): ScaleSegment => {
    const answered = state.answers[i];
    if (answered) return answered.correct ? 'right' : 'wrong';
    return i === state.current ? 'current' : 'upcoming';
  });
  return {
    question: state.current + 1,
    total: state.questions.length,
    right: state.answers.filter((a) => a.correct).length,
    segments,
  };
}
