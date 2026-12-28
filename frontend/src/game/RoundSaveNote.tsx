import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { useAuth } from '../auth/authContext';
import { authLinkState } from '../auth/returnTo';
import { ApiError } from '../data/api';
import { useLeaderboardsApi } from '../data/leaderboardsContext';
import type { GlobeChanges } from '../data/progress';
import type { BoardPlace } from '../data/rounds';
import { useRoundsApi } from '../data/roundsContext';
import { ordinal } from '../screens/format';
import { areaOfMode, AREA_WORDS } from './areas/areaGames';
import { findGameMode } from './modes/registry';
import { askPlaceOnce } from './askPlaceOnce';
import { regionsLabel } from './regions';
import { DEFAULT_QUESTION_COUNT, type RoundConfig, type RoundResult } from './engine/types';
import { clearPendingRound, hasBegunAnother, keepPendingRound } from './pendingRound';
import { markShownSaved } from './shownResults';

interface RoundSaveNoteProps {
  /** The id the round is saved under, made once per round (RoundView). */
  roundId: string;
  result: RoundResult;
  /**
   * Called once the round is saved, e.g. to say whether it is a new best, with what it changed
   * on the player's globe (ADR 0057).
   */
  onSaved?: (globe: GlobeChanges | null) => void;
  /** False to hold the save back for now, e.g. until the player's bests are read. */
  ready?: boolean;
  /** Results shown again that were saved before (ADR 0052), with their place: not saved twice. */
  saved?: { place: BoardPlace | null };
  /** Whose round it is, if known, also when their login ended: kept for them only. */
  owner?: string;
}

type SaveState =
  | { status: 'idle' }
  | { status: 'saving' }
  | { status: 'saved'; place: BoardPlace | null }
  | { status: 'failed'; message: string; canRetry: boolean; loggedOut: boolean };

/**
 * The results screen's line about saving the round (ADR 0012). A logged-in player's
 * round is saved once, by itself; a logged-out player is offered to log in, and the
 * round is kept (`pendingRound`) so it can be saved once they're back, with the place it
 * would have on its board as a reason to (ADR 0040). Nothing while
 * the session loads or when the API can't be reached: the game never needs it. The note
 * never takes focus from "Play again".
 */
function RoundSaveNote({
  roundId,
  result,
  onSaved,
  ready = true,
  saved,
  owner,
}: RoundSaveNoteProps) {
  const { state: auth, sessionExpired } = useAuth();
  const api = useRoundsApi();
  const location = useLocation();
  const [save, setSave] = useState<SaveState>(
    saved ? { status: 'saved', place: saved.place } : { status: 'idle' },
  );
  // A ref, so StrictMode's double effects don't send the round twice.
  const started = useRef(saved !== undefined);
  // Who the round is being saved for: after a 401 it is kept for them only.
  const savingFor = useRef<string | undefined>(undefined);
  const noteRef = useRef<HTMLParagraphElement>(null);

  const send = useCallback(() => {
    api.save(roundId, result).then(
      ({ place, globe }) => {
        clearPendingRound(roundId);
        markShownSaved(roundId, { place, globe });
        setSave({ status: 'saved', place });
        onSaved?.(globe);
      },
      (error: unknown) => {
        const failed = failure(error);
        setSave({ status: 'failed', ...failed });
        if (failed.loggedOut) {
          // Keep the round for after logging in again, and show the player as logged
          // out everywhere: the session ended on the server.
          if (!hasBegunAnother(roundId)) keepPendingRound(roundId, result, savingFor.current);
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
    if (offerLogin) keepPendingRound(roundId, result, owner);
  }, [offerLogin, roundId, result, owner]);
  const wouldBe = useWouldBe(offerLogin, roundId, result);

  const board = boardName(result.config);
  const { modeId } = result.config;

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
          {save.place?.thisRound && <> {placeText(save.place, board)}</>}
          {result.config.territories && <> With territories, it’s on no leaderboard.</>}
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
          {wouldBe !== null && (
            <>
              That would put you <strong>{ordinal(wouldBe)}</strong> on {board}.{' '}
            </>
          )}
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
          )}{' '}
          to save this round
          {result.score > 0 && !areaOfMode(modeId) && !findGameMode(modeId)?.offGlobe && (
            <> and put the countries you got right on your globe</>
          )}
          .
        </>
      )}
    </p>
  );
}

/** "the Europe leaderboard", "the world leaderboard", "the Norway leaderboard". */
function boardName({ modeId, regions }: RoundConfig) {
  const country = areaOfMode(modeId);
  const where = country ? AREA_WORDS[country].label : (regionsLabel(regions) ?? 'world');
  return `the ${where} leaderboard`;
}

/**
 * The rank the round would have if it were saved; null while not asked or not known, and
 * for a round on no board (several regions, territories, another question count, too fast). If the
 * server can't say, the note just goes without it.
 */
function useWouldBe(ask: boolean, id: string, { config, score, total, durationMs }: RoundResult) {
  const api = useLeaderboardsApi();
  const [rank, setRank] = useState<number | null>(null);
  const { modeId, answerMethod, regions, territories } = config;
  // Rounds with territories are on no board (ADR 0046). One on counties or states always asks
  // them all (ADR 0069).
  const onABoard =
    regions.length <= 1 &&
    !territories &&
    (total === DEFAULT_QUESTION_COUNT || areaOfMode(modeId) !== undefined);
  const region = regions[0] ?? null;
  useEffect(() => {
    if (!ask || !onABoard) return;
    let current = true;
    askPlaceOnce(id, () => api.wouldRank(modeId, answerMethod, region, { score, durationMs })).then(
      (found) => {
        if (current) setRank(found);
      },
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [api, ask, id, onABoard, modeId, answerMethod, region, score, durationMs]);
  return rank;
}

/**
 * Where the saved round put the player on its board (ADR 0022): "That puts you 4th on
 * the Europe leaderboard." Not said when an earlier round of theirs ranks higher (ADR 0063).
 */
function placeText(place: BoardPlace, board: string) {
  return (
    <>
      That puts you <strong>{ordinal(place.rank)}</strong> on {board}.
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
