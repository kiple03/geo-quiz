import { useCallback, useEffect, useReducer, useState } from 'react';
import { useAuth } from '../../auth/authContext';
import { ApiError } from '../../data/api';
import type { SessionUser } from '../../data/auth';
import type { LetterResult, LetterResultsApi } from '../../data/letterResults';
import { useLetterResultsApi } from '../../data/letterResultsContext';
import type { Letter } from '../../data/letters';
import { useOwner } from '../useOwner';
import { dropSentLetters, keepLetter, keptLetters, type Counts } from './keptLetters';

/** The player's letters: those with a country found, by letter. */
export type LetterResults = ReadonlyMap<string, LetterResult>;

/**
 * What the server last said, so that going to a letter and back shows it at once. By login, not by
 * name: a new account may have the name of a deleted one (ADR 0016).
 */
const lastSeen = new WeakMap<SessionUser, Saved>();

interface Saved {
  saved: LetterResult[];
  /** Which question this answers: a slow answer to an older one never replaces it. */
  asked: number;
}
let asked = 0;

/**
 * The player's letters (ADR 0077): the server's, and what it doesn't have yet. Opening a page of
 * the game sends that, what was found while logged out too. `results` is null until they are
 * known; `failed` when the server's can't be had, and what this browser has is shown. `leftBy`:
 * who played the letter that a reload goes on with, if known.
 */
export function useLetterResults(letters: readonly Letter[] | null, leftBy?: string) {
  const { state: auth, sessionExpired } = useAuth();
  const api = useLetterResultsApi();
  const user = auth.status === 'user' ? auth.user : null;
  const username = user?.username;
  /** Whose the letter being played is: still the player's if their login ends meanwhile. */
  const owner = useOwner(leftBy);
  const [server, setServer] = useState<{ user: SessionUser; failed: boolean } | null>(null);
  /** What is kept in the browser is read anew. */
  const [, readAgain] = useReducer((n: number) => n + 1, 0);

  const send = useCallback(() => {
    if (!letters || !user) return;
    const mine = ++asked;
    saveAndRead(api, user.username, letters).then(
      (saved) => {
        if (mine > (lastSeen.get(user)?.asked ?? 0)) lastSeen.set(user, { saved, asked: mine });
        setServer({ user, failed: false });
      },
      (error: unknown) => {
        if (isExpired(error)) sessionExpired();
        setServer({ user, failed: !lastSeen.has(user) });
      },
    );
  }, [api, letters, user, sessionExpired]);

  useEffect(() => send(), [send]);

  /** Notes a country found; `send` has the server know. */
  const keep = useCallback(
    (letter: string, found: number) => {
      keepLetter(letter, found, owner);
      readAgain();
    },
    [owner],
  );

  const saved = user ? lastSeen.get(user)?.saved : [];
  const failed = user !== null && server?.user === user && server.failed;
  // Once shown they stay: when it turns out late who is logged in, a letter may be under way.
  const [shown, setShown] = useState(false);
  const known = saved !== undefined || failed || shown;
  const ready = letters !== null && auth.status !== 'loading' && known;
  if (ready && !shown) setShown(true);
  const results = ready ? joined(saved ?? [], keptLetters(username), letters) : null;
  /** A letter ended: it is counted, and saved. */
  const finished = useCallback(() => {
    api.countGame().catch(() => undefined);
    send();
  }, [api, send]);
  return { results, failed, owner, keep, send, finished };
}

const isExpired = (error: unknown) => error instanceof ApiError && error.status === 401;

/** Sends what only the browser has, and gives all the server has after that. */
async function saveAndRead(api: LetterResultsApi, username: string, letters: readonly Letter[]) {
  const kept = keptLetters(username);
  const sent = sendable(kept, letters);
  if (Object.keys(sent).length > 0) {
    try {
      const saved = await api.add(sent);
      dropSentLetters(kept, username);
      return saved;
    } catch (error) {
      if (isExpired(error)) throw error;
      // They stay in the browser, for the next time.
    }
  }
  return api.mine();
}

/** Nothing the server would refuse: a letter may have fewer countries than it had. */
function sendable(kept: Counts, letters: readonly Letter[]): Counts {
  return Object.fromEntries(
    letters.flatMap(({ letter, countries }) =>
      kept[letter] ? [[letter, Math.min(kept[letter], countries.length)]] : [],
    ),
  );
}

function joined(
  saved: readonly LetterResult[],
  kept: Counts,
  letters: readonly Letter[],
): LetterResults {
  const results = new Map(saved.map((result) => [result.letter, result]));
  for (const { letter, countries } of letters) {
    const found = kept[letter];
    if (!found) continue;
    const before = results.get(letter);
    results.set(letter, {
      letter,
      found: Math.max(found, before?.found ?? 0),
      collected: before?.collected === true || found >= countries.length,
    });
  }
  return results;
}

/** The next letter to collect, in the alphabet's order from `after`; undefined once all are. */
export function nextLetter(
  letters: readonly Letter[],
  results: LetterResults,
  after = -1,
): Letter | undefined {
  return [...letters.slice(after + 1), ...letters.slice(0, after + 1)].find(
    ({ letter }) => !results.get(letter)?.collected,
  );
}
