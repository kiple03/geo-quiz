import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { useAuth } from '../auth/authContext';
import { authLinkState } from '../auth/returnTo';
import { ApiError } from '../data/api';
import type { BoardPlace } from '../data/rounds';
import { useRoundsApi } from '../data/roundsContext';
import { ordinal } from '../screens/format';
import { regionsLabel } from './regions';
import type { RoundResult } from './engine/types';
import { clearPendingRound, keepPendingRound } from './pendingRound';

interface RoundSaveNoteProps {
  /** The id the round is saved under, made once per round (RoundView). */
  roundId: string;
  result: RoundResult;
  /** Called once the round is saved, e.g. to say whether it is a new best. */
  onSaved?: () => void;
  /** False to hold the save back for now, e.g. until the player's bests are read. */
  ready?: boolean;
}

type SaveState =
  | { status: 'idle' }
  | { status: 'saving' }
  | { status: 'saved'; place: BoardPlace | null }
  | { status: 'failed'; message: string; canRetry: boolean; loggedOut: boolean };

/**
 * The results screen's line about saving the round (ADR 0012). A logged-in player's
 * round is saved once, by itself; a logged-out player is offered to log in, and the
 * round is kept (`pendingRound`) so it can be saved once they're back. Nothing while
 * the session loads or when the API can't be reached: the game never needs it. The note
 * never takes focus from "Play again".
 */
function RoundSaveNote({ roundId, result, onSaved, ready = true }: RoundSaveNoteProps) {
  const { state: auth, sessionExpired } = useAuth();
  const api = useRoundsApi();
  const location = useLocation();
  const [save, setSave] = useState<SaveState>({ status: 'idle' });
  // A ref, so StrictMode's double effects don't send the round twice.
  const started = useRef(false);
  // Who the round is being saved for: after a 401 it is kept for them only.
  const savingFor = useRef<string | undefined>(undefined);
  const noteRef = useRef<HTMLParagraphElement>(null);

  const send = useCallback(() => {
    api.save(roundId, result).then(
      ({ place }) => {
        clearPendingRound(roundId);
        setSave({ status: 'saved', place });
        onSaved?.();
      },
      (error: unknown) => {
        const failed = failure(error);
        setSave({ status: 'failed', ...failed });
        if (failed.loggedOut) {
          // Keep the round for after logging in again, and show the player as logged
          // out everywhere: the session ended on the server.
          keepPendingRound(roundId, result, savingFor.current);
          sessionExpired();
        } else if (!failed.canRetry) {
          // The server rejected it: this round can never be saved.
          clearPendingRound(roundId);
        }
      },
    );
  }, [api, roundId, result, sessionExpired, onSaved]);

  // Saves as soon as the player is known to be logged in, also if the session was
  // still loading when the round ended.
  const username = auth.status === 'user' ? auth.user.username : undefined;
  const loggedIn = username !== undefined;
  useEffect(() => {
    if (username === undefined || started.current || !ready) return;
    started.current = true;
    savingFor.current = username;
    // From here on the note follows the save, not the session (e.g. a logout meanwhile).
    setSave({ status: 'saving' });
    send();
  }, [username, send, ready]);

  // A logged-out player is offered to log in: keep the round until they're back.
  const offerLogin = save.status === 'idle' && auth.status === 'anonymous';
  useEffect(() => {
    if (offerLogin) keepPendingRound(roundId, result);
  }, [offerLogin, roundId, result]);

  function retry() {
    // "Try again" is about to disappear: keep focus on the note instead of the page.
    noteRef.current?.focus();
    setSave({ status: 'saving' });
    send();
  }

  return (
    // A live region, always rendered so screen readers pick up the change. Not
    // role="status": the game modes use that for their answer feedback.
    <p className="results-save" aria-live="polite" ref={noteRef} tabIndex={-1}>
      {save.status === 'saved' && (
        <>
          Saved to <Link to="/scores">your scores</Link>.
          {save.place && <> {placeText(save.place)}</>}
        </>
      )}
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
              again to save this round.
            </>
          )}
        </>
      )}
      {(save.status === 'saving' || (save.status === 'idle' && loggedIn)) && 'Saving…'}
      {offerLogin && (
        <>
          <Link to="/login" state={authLinkState(location)}>
            Log in
          </Link>{' '}
          or{' '}
          <Link to="/register" state={authLinkState(location)}>
            register
          </Link>{' '}
          to save this round.
        </>
      )}
    </p>
  );
}

/**
 * Where the saved round put the player on its board (ADR 0022): "That puts you 4th on
 * the Europe leaderboard." Or, when an earlier round of theirs ranks higher, "Your best
 * puts you 2nd ...".
 */
function placeText(place: BoardPlace) {
  const board = `the ${place.region === null ? 'world' : regionsLabel([place.region])} leaderboard`;
  const who = place.thisRound ? 'That puts you' : 'Your best puts you';
  return (
    <>
      {who} <strong>{ordinal(place.rank)}</strong> on {board}.
    </>
  );
}

/**
 * What to tell the player when saving failed, whether trying again can help, and whether
 * the session has ended (401).
 */
function failure(error: unknown) {
  const failed = (message: string, canRetry: boolean, loggedOut = false) => ({
    message,
    canRetry,
    loggedOut,
  });
  if (error instanceof ApiError) {
    if (!error.reachedApi) return failed("Couldn't save: can't reach the server.", true);
    if (error.status === 401)
      return failed("Couldn't save: you're no longer logged in.", false, true);
    if (error.status === 400) {
      return failed("Couldn't save: the server didn't accept this round.", false);
    }
    // A rate limit (ADR 0015): the round is fine, it can be saved a bit later. The
    // server's detail says how long to wait ("Too many requests. Wait 3 minutes, …").
    if (error.status === 429) return failed(`Couldn't save right now. ${error.message}`, true);
  }
  return failed("Couldn't save: something went wrong on the server.", true);
}

export default RoundSaveNote;
