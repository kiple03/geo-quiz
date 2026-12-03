import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { useAuth } from '../auth/authContext';
import { authLinkState } from '../auth/returnTo';
import { ApiError } from '../data/api';
import { useRoundsApi } from '../data/roundsContext';
import type { RoundResult } from './engine/types';

interface RoundSaveNoteProps {
  /** The id the round is saved under, made once per round (RoundView). */
  roundId: string;
  result: RoundResult;
}

type SaveState =
  | { status: 'idle' }
  | { status: 'saving' }
  | { status: 'saved' }
  | { status: 'failed'; message: string; canRetry: boolean; loggedOut: boolean };

/**
 * The results screen's line about saving the round (ADR 0012). A logged-in player's
 * round is saved once, by itself; a logged-out player is offered to log in. Nothing
 * while the session loads or when the API can't be reached: the game never needs it.
 * The note never takes focus from "Play again".
 */
function RoundSaveNote({ roundId, result }: RoundSaveNoteProps) {
  const { state: auth, sessionExpired } = useAuth();
  const api = useRoundsApi();
  const location = useLocation();
  const [save, setSave] = useState<SaveState>({ status: 'idle' });
  // A ref, so StrictMode's double effects don't send the round twice.
  const started = useRef(false);
  const noteRef = useRef<HTMLParagraphElement>(null);

  const send = useCallback(() => {
    api.save(roundId, result).then(
      () => setSave({ status: 'saved' }),
      (error: unknown) => {
        const failed = failure(error);
        setSave({ status: 'failed', ...failed });
        // The session ended on the server: show the player as logged out everywhere.
        if (failed.loggedOut) sessionExpired();
      },
    );
  }, [api, roundId, result, sessionExpired]);

  // Saves as soon as the player is known to be logged in, also if the session was
  // still loading when the round ended.
  const loggedIn = auth.status === 'user';
  useEffect(() => {
    if (!loggedIn || started.current) return;
    started.current = true;
    // From here on the note follows the save, not the session (e.g. a logout meanwhile).
    setSave({ status: 'saving' });
    send();
  }, [loggedIn, send]);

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
              again to save your next rounds.
            </>
          )}
        </>
      )}
      {(save.status === 'saving' || (save.status === 'idle' && loggedIn)) && 'Saving…'}
      {save.status === 'idle' && auth.status === 'anonymous' && (
        <>
          <Link to="/login" state={authLinkState(location)}>
            Log in
          </Link>{' '}
          or{' '}
          <Link to="/register" state={authLinkState(location)}>
            register
          </Link>{' '}
          to save your scores.
        </>
      )}
    </p>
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
  }
  return failed("Couldn't save: something went wrong on the server.", true);
}

export default RoundSaveNote;
