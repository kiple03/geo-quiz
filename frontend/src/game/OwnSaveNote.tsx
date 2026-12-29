import { useCallback, useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import { useAuth } from '../auth/authContext';
import { authLinkState } from '../auth/returnTo';
import type { KeptSlot } from './keptSlot';
import { saveFailure, type SaveFailure } from './saveFailure';
import { markShownSaved } from './shownResults';

interface OwnSaveNoteProps<Round> {
  /** What is saved, in words: "round". */
  what: string;
  round: Round;
  roundId: string;
  /** Where the round waits in the tab. */
  slot: KeptSlot<Round>;
  /** Saves the round, and answers with what to say of it, if more than "Saved." */
  send: () => Promise<ReactNode>;
  /** False to hold the save back, until the player's best before is read. */
  ready: boolean;
  onSaved?: () => void;
  /** Results shown again that were saved before: not saved twice. */
  saved?: true;
  /** Whose round it is, if known: kept for them only. */
  owner?: string;
}

type SaveState =
  | { status: 'idle' | 'saving' }
  | { status: 'saved'; note?: ReactNode }
  | ({ status: 'failed' } & SaveFailure);

/**
 * The line about saving in a game that keeps only the player's best (ADRs 0078, 0080), like the
 * other games' (`fill/FillSaveNote`): a logged-in player's round is sent once. A logged-out
 * player is offered to log in, and the round waits in the tab until they are back.
 */
function OwnSaveNote<Round>({
  what,
  round,
  roundId,
  slot,
  send,
  ready,
  onSaved,
  saved,
  owner,
}: OwnSaveNoteProps<Round>) {
  const { state: auth, sessionExpired } = useAuth();
  const location = useLocation();
  const [save, setSave] = useState<SaveState>({ status: saved ? 'saved' : 'idle' });
  const started = useRef(saved === true);
  const savingFor = useRef<string | undefined>(undefined);

  const start = useCallback(() => {
    setSave({ status: 'saving' });
    send().then(
      (note) => {
        slot.dropOf(roundId);
        markShownSaved(roundId, true);
        setSave({ status: 'saved', note });
        onSaved?.();
      },
      (error: unknown) => {
        const failed = saveFailure(error, what);
        setSave({ status: 'failed', ...failed });
        if (failed.loggedOut) {
          if (!slot.hasBegunAnother(roundId)) slot.keep(round, savingFor.current, roundId);
          sessionExpired();
        } else if (!failed.canRetry) {
          slot.dropOf(roundId);
        }
      },
    );
  }, [send, what, round, roundId, slot, sessionExpired, onSaved]);

  const username = auth.status === 'user' ? auth.user.username : undefined;
  const startOnce = useEffectEvent((player: string) => {
    if (started.current) return;
    started.current = true;
    savingFor.current = player;
    start();
  });
  useEffect(() => {
    if (username !== undefined && ready) startOnce(username);
  }, [username, ready]);

  const offerLogin = save.status === 'idle' && auth.status === 'anonymous';
  useEffect(() => {
    if (offerLogin) slot.keep(round, owner, roundId);
  }, [offerLogin, slot, round, owner, roundId]);

  const link = authLinkState(location);
  return (
    // Always rendered, so screen readers pick up the change.
    <p className="results-save" aria-live="polite">
      {save.status === 'saved' && (save.note ?? 'Saved.')}
      {save.status === 'failed' && (
        <>
          {save.message}
          {save.canRetry && (
            <>
              {' '}
              <button type="button" className="results-save-retry" onClick={start}>
                Try again
              </button>
            </>
          )}
          {save.loggedOut && (
            <>
              {' '}
              <Link to="/login" state={link}>
                Log in
              </Link>{' '}
              again to save this {what}.
            </>
          )}
        </>
      )}
      {(save.status === 'saving' || (save.status === 'idle' && username !== undefined)) &&
        'Saving…'}
      {offerLogin && (
        <>
          <Link to="/login" state={link}>
            Log in
          </Link>{' '}
          {owner === undefined ? (
            <>
              or{' '}
              <Link to="/register" state={link}>
                register
              </Link>
            </>
          ) : (
            // Only its player can.
            'again'
          )}{' '}
          to save this {what}.
        </>
      )}
    </p>
  );
}

export default OwnSaveNote;
