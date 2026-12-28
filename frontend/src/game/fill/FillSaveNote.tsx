import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { useAuth } from '../../auth/authContext';
import { authLinkState } from '../../auth/returnTo';
import { ApiError } from '../../data/api';
import type { FillPlace, FillToSave } from '../../data/fillResults';
import { useFillResultsApi } from '../../data/fillResultsContext';
import { ordinal } from '../../screens/format';
import { durationOf, type FillGame } from './fillGame';
import { fillBoardName, fillIdOf } from './fillSettings';
import { markShownSaved } from '../shownResults';
import { askPlaceOnce } from '../askPlaceOnce';
import { dropFinishedFillOf, isPlayingFill, keepFinishedFill } from './keptGame';

interface FillSaveNoteProps {
  /** The id the game is saved under, made once per game shown. */
  resultId: string;
  game: FillGame;
  /** False to hold the save back, until the player's best before is read. */
  ready: boolean;
  onSaved: () => void;
  /** A map shown again that was saved before (ADR 0052), with its place: not saved twice. */
  saved?: { place: FillPlace | null };
  /** Whose game it is, if known, also when their login ended: kept for them only. */
  owner?: string;
}

type SaveState =
  | { status: 'idle' }
  | { status: 'saving' }
  | { status: 'saved'; place: FillPlace | null }
  | { status: 'failed'; message: string; canRetry: boolean; loggedOut: boolean };

/** A finished game as the API takes it. */
function toSave(game: FillGame): FillToSave {
  return {
    region: game.region,
    hard: game.hard,
    total: game.total,
    startedAt: game.startedAt ?? 0,
    finishedAt: game.finishedAt ?? 0,
    durationMs: durationOf(game),
    found: game.found.map(({ id, atMs }) => ({ id, atMs })),
  };
}

/**
 * The end's line about saving (ADR 0047), like the rounds' `RoundSaveNote`: a logged-in
 * player's game is saved once, by itself, with their place on its board ("12th on the
 * hard Europe leaderboard."); a logged-out player is told the place it would have and offered to log in,
 * and the game is kept in the tab to be saved once they're back. A game with no country found
 * isn't saved. Never takes focus.
 */
function FillSaveNote({ resultId, game, ready, onSaved, saved, owner }: FillSaveNoteProps) {
  const { state: auth, sessionExpired } = useAuth();
  const api = useFillResultsApi();
  const location = useLocation();
  const [save, setSave] = useState<SaveState>(
    saved ? { status: 'saved', place: saved.place } : { status: 'idle' },
  );
  const started = useRef(saved !== undefined);
  const savingFor = useRef<string | undefined>(undefined);
  const worth = game.found.length > 0;

  const send = useCallback(() => {
    api.save(resultId, toSave(game)).then(
      ({ place }) => {
        dropFinishedFillOf(resultId);
        markShownSaved(resultId, { place });
        setSave({ status: 'saved', place });
        onSaved();
      },
      (error: unknown) => {
        const failed = failure(error);
        setSave({ status: 'failed', ...failed });
        if (failed.loggedOut) {
          if (!isPlayingFill()) keepFinishedFill(game, resultId, savingFor.current);
          sessionExpired();
        } else if (!failed.canRetry) {
          dropFinishedFillOf(resultId);
        }
      },
    );
  }, [api, resultId, game, sessionExpired, onSaved]);

  const username = auth.status === 'user' ? auth.user.username : undefined;
  useEffect(() => {
    if (username === undefined || started.current || !ready || !worth) return;
    started.current = true;
    savingFor.current = username;
    setSave({ status: 'saving' });
    send();
  }, [username, send, ready, worth]);

  const offerLogin = worth && save.status === 'idle' && auth.status === 'anonymous';
  useEffect(() => {
    if (offerLogin) keepFinishedFill(game, resultId, owner);
  }, [offerLogin, game, resultId, owner]);
  const wouldBe = useWouldBe(offerLogin, resultId, game);

  function retry() {
    setSave({ status: 'saving' });
    send();
  }

  const loginLinks = (
    <>
      <Link to="/login" state={authLinkState(location)}>
        Log in
      </Link>{' '}
      {owner === undefined ? (
        <>
          or{' '}
          <Link to="/register" state={authLinkState(location)}>
            register
          </Link>
        </>
      ) : (
        // Only its player can.
        'again'
      )}
    </>
  );

  return (
    // Always rendered, so screen readers pick up the change.
    <p className="fill-save note" aria-live="polite">
      {save.status === 'saved' &&
        (save.place ? (
          <>
            {ordinal(save.place.rank)} on {fillBoardName(game)}.
          </>
        ) : (
          <>
            Saved to <Link to={`/scores/${fillIdOf(game)}`}>your scores</Link>.
          </>
        ))}
      {save.status === 'failed' && (
        <>
          {save.message}
          {save.canRetry && (
            <>
              {' '}
              <button type="button" className="results-save-retry" onClick={retry}>
                Try again
              </button>
            </>
          )}
          {save.loggedOut && (
            <>
              {' '}
              <Link to="/login" state={authLinkState(location)}>
                Log in
              </Link>{' '}
              again to save this map.
            </>
          )}
        </>
      )}
      {(save.status === 'saving' || (save.status === 'idle' && username !== undefined && worth)) &&
        'Saving…'}
      {offerLogin && (
        <>
          {wouldBe !== null && (
            <>
              This would be {ordinal(wouldBe)} on {fillBoardName(game)}.{' '}
            </>
          )}
          {loginLinks} to save this map.
        </>
      )}
    </p>
  );
}

/** The rank the game would have on its board; null while not known. */
function useWouldBe(ask: boolean, id: string, game: FillGame) {
  const api = useFillResultsApi();
  const [rank, setRank] = useState<number | null>(null);
  const found = game.found.length;
  const durationMs = durationOf(game);
  const { region, hard } = game;
  useEffect(() => {
    if (!ask) return;
    let current = true;
    askPlaceOnce(id, () => api.wouldRank({ region, hard }, { found, durationMs })).then(
      (answer) => {
        if (current) setRank(answer);
      },
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [api, ask, id, region, hard, found, durationMs]);
  return rank;
}

function failure(error: unknown) {
  const failed = (message: string, canRetry: boolean, loggedOut = false) => ({
    message,
    canRetry,
    loggedOut,
  });
  if (error instanceof ApiError) {
    if (!error.reachedApi) return failed('Couldn’t save: can’t reach the server.', true);
    if (error.status === 401)
      return failed('Couldn’t save: you’re no longer logged in.', false, true);
    if (error.status === 400)
      return failed('Couldn’t save: the server didn’t accept this map.', false);
    if (error.status === 429) return failed(`Couldn’t save right now. ${error.message}`, true);
  }
  return failed('Couldn’t save: something went wrong on the server.', true);
}

export default FillSaveNote;
