import { useCallback, useEffect, useReducer, useState } from 'react';
import { useAuth } from '../../auth/authContext';
import { ApiError } from '../../data/api';
import type { LetterResult, LetterResultsApi } from '../../data/letterResults';
import { useLetterResultsApi } from '../../data/letterResultsContext';
import type { Letter } from '../../data/letters';
import { dropSentLetters, keepLetter, keptLetters, type Counts } from './keptLetters';

/** The player's letters: those with a country found, by letter. */
export type LetterResults = ReadonlyMap<string, LetterResult>;

/** What the server last said, so that going to a letter and back shows it at once. */
const lastSeen = new WeakMap<LetterResultsApi, { username: string; saved: LetterResult[] }>();

/**
 * The player's letters (ADR 0077): the server's, and what it doesn't have yet. Opening a page of
 * the game sends that, what was found while logged out too. `results` is null until they are
 * known; `failed` when the server's can't be had, and what this browser has is shown.
 */
export function useLetterResults(letters: readonly Letter[] | null) {
  const { state: auth, sessionExpired } = useAuth();
  const api = useLetterResultsApi();
  const username = auth.status === 'user' ? auth.user.username : undefined;
  const [server, setServer] = useState<{
    username: string;
    saved: LetterResult[];
    failed?: boolean;
  } | null>(() => lastSeen.get(api) ?? null);
  /** What is kept in the browser is read anew. */
  const [, readAgain] = useReducer((n: number) => n + 1, 0);

  const send = useCallback(() => {
    if (!letters || username === undefined) return;
    saveAndRead(api, username, letters).then(
      (saved) => {
        lastSeen.set(api, { username, saved });
        setServer({ username, saved });
      },
      (error: unknown) => {
        if (isExpired(error)) sessionExpired();
        setServer((now) =>
          now?.username === username ? now : { username, saved: [], failed: true },
        );
      },
    );
  }, [api, letters, username, sessionExpired]);

  useEffect(() => send(), [send]);

  /** Notes a country found; `send` has the server know. */
  const keep = useCallback(
    (letter: string, found: number) => {
      keepLetter(letter, found, username);
      readAgain();
    },
    [username],
  );

  const known = username === undefined || server?.username === username;
  const ready = letters !== null && auth.status !== 'loading' && known;
  const saved = username === undefined ? [] : (server?.saved ?? []);
  const results = ready ? joined(saved, keptLetters(username), letters) : null;
  /** A letter ended: it is counted, and saved. */
  const finished = useCallback(() => {
    api.countGame().catch(() => undefined);
    send();
  }, [api, send]);
  const failed = username !== undefined && server?.failed === true;
  return { results, failed, keep, send, finished };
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
