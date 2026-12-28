import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { useAuth } from '../../auth/authContext';
import { authLinkState } from '../../auth/returnTo';
import type { CityLevel } from '../../data/cities';
import { cityBestFor } from '../../data/cityResults';
import { useCityResultsApi } from '../../data/cityResultsContext';
import { saveFailure, type SaveFailure } from '../saveFailure';
import { markShownSaved } from '../shownResults';
import { isBetterScore, scoreOf, type CityRound, type CityScore } from './cityRound';
import { dropKeptCitiesOf, hasBegunAnother, keepCities } from './keptCities';
import { triesAndKm } from './kmText';

interface CitySaveNoteProps {
  round: CityRound;
  level: CityLevel;
  roundId: string;
  /** False to hold the save back, until the player's best before is read. */
  ready: boolean;
  onSaved: () => void;
  /** Results shown again that were saved before: not saved twice. */
  saved?: true;
  /** Whose round it is, if known: kept for them only. */
  owner?: string;
}

type SaveState =
  | { status: 'idle' | 'saving' }
  /** `best`: the player's, now; undefined for results shown again. */
  | { status: 'saved'; best?: CityScore }
  | ({ status: 'failed' } & SaveFailure);

/**
 * The line about saving (ADR 0078), like the other games' (`fill/FillSaveNote`): a logged-in
 * player's round is sent once, and kept if it is their best. A logged-out player is offered to
 * log in, and the round waits in the tab until they are back.
 */
function CitySaveNote({ round, level, roundId, ready, onSaved, saved, owner }: CitySaveNoteProps) {
  const { state: auth, sessionExpired } = useAuth();
  const api = useCityResultsApi();
  const location = useLocation();
  const [save, setSave] = useState<SaveState>({ status: saved ? 'saved' : 'idle' });
  const started = useRef(saved === true);
  const savingFor = useRef<string | undefined>(undefined);

  const send = useCallback(() => {
    const cities = round.cities.map((name, i) => ({
      name,
      guesses: round.answers[i].guesses.map(({ at }) => at),
    }));
    api.save({ region: round.region, level, cities }).then(
      (bests) => {
        dropKeptCitiesOf(roundId);
        markShownSaved(roundId, true);
        setSave({ status: 'saved', best: cityBestFor(bests, round.region, level) });
        onSaved();
      },
      (error: unknown) => {
        const failed = saveFailure(error, 'round');
        setSave({ status: 'failed', ...failed });
        if (failed.loggedOut) {
          if (!hasBegunAnother(roundId)) keepCities(round, savingFor.current, roundId);
          sessionExpired();
        } else if (!failed.canRetry) {
          dropKeptCitiesOf(roundId);
        }
      },
    );
  }, [api, round, level, roundId, sessionExpired, onSaved]);

  const username = auth.status === 'user' ? auth.user.username : undefined;
  useEffect(() => {
    if (username === undefined || started.current || !ready) return;
    started.current = true;
    savingFor.current = username;
    setSave({ status: 'saving' });
    send();
  }, [username, send, ready]);

  const offerLogin = save.status === 'idle' && auth.status === 'anonymous';
  useEffect(() => {
    if (offerLogin) keepCities(round, owner, roundId);
  }, [offerLogin, round, owner, roundId]);

  const best = save.status === 'saved' ? save.best : undefined;
  const link = authLinkState(location);
  return (
    // Always rendered, so screen readers pick up the change.
    <p className="results-save" aria-live="polite">
      {save.status === 'saved' &&
        (best && isBetterScore(best, scoreOf(round)) ? (
          <>
            Your best here is still {best.found} of {round.cities.length} {triesAndKm(best)}.
          </>
        ) : (
          'Saved.'
        ))}
      {save.status === 'failed' && (
        <>
          {save.message}
          {save.canRetry && (
            <>
              {' '}
              <button
                type="button"
                className="results-save-retry"
                onClick={() => {
                  setSave({ status: 'saving' });
                  send();
                }}
              >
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
              again to save this round.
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
          to save this round.
        </>
      )}
    </p>
  );
}

export default CitySaveNote;
