import { useAuth } from '../auth/authContext';
import { useGameData } from '../data/gameDataContext';
import type { GameData } from '../data/load';
import type { ScaleSegment } from '../ui/ScaleBar';
import { areaOfMode } from './areas/areaGames';
import { waitingRound, type PlayingRound } from './pendingRound';
import { countryIdsInRound } from './setup';

/**
 * The round this tab's player left unfinished (ADR 0029), for the start screens and the
 * home page to offer; undefined when there is none, it is someone else's, or it no longer fits the data. A round
 * with a known player waits for the session, like the play page (`GameScreen`), so it is
 * never offered to someone else meanwhile. Read on every render: the slot is small, and
 * it only changes on the play page.
 */
export function useWaitingRound(): PlayingRound | undefined {
  const { state } = useAuth();
  const data = useGameData();
  const round = waitingRound(state.status === 'user' ? state.user.username : undefined);
  if (state.status === 'loading' && round?.owner !== undefined) return undefined;
  // Counties and states (ADR 0069) are only loaded on their own page, which checks it.
  if (round && areaOfMode(round.state.config.modeId)) return round;
  if (round && data.status === 'ready' && !canGoOnWith(round, data.data)) return undefined;
  return round;
}

/**
 * Whether a round left earlier still fits the data: a new dataset may have dropped a country it
 * asks about or was answered with, or moved one out of the round's regions (ADR 0050), and the
 * server would refuse the round.
 */
export function canGoOnWith({ state }: PlayingRound, data: GameData): boolean {
  const known = (id: string) => data.countriesById.has(id);
  const asked = countryIdsInRound(data, state.config);
  return (
    state.questions.every((q) => asked.has(q.targetId) && (q.options ?? []).every(known)) &&
    state.answers.every(({ answer }) => answer === '' || known(answer))
  );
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
