import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../../auth/authContext';
import { ApiError } from '../../data/api';
import type { SavedRound, SettingsBest } from '../../data/rounds';
import { useRoundsApi } from '../../data/roundsContext';

/** The answer to one request for a player's rounds and bests. */
export type ScoresLoad =
  | {
      request: string;
      status: 'ready';
      /** Every round loaded so far, newest first; the first `shown` (all, at most) are on the page. */
      rounds: SavedRound[];
      shown: number;
      next: string | null;
      /** Null when the bests couldn't be loaded: the rounds are shown anyway. */
      bests: SettingsBest[] | null;
    }
  | { request: string; status: 'error'; unreachable: boolean };

/** "Show more" while it loads the next page, or after that failed. */
export type MoreLoad =
  | { request: string; status: 'loading' }
  | { request: string; status: 'error'; unreachable: boolean };

/** How many rounds a page shows at first, and how many more each "Show more" adds. */
export const ROUNDS_STEP = 5;

/**
 * The logged-in player's rounds (one game's, with `modeId`) and their bests, for the
 * My scores pages (ADR 0012, issue #53). The rounds show `ROUNDS_STEP` more at a time,
 * from pages of 20 that load when needed; focus moves to the first new row
 * (`rowsRef` on the rows' `tbody`). An answer for another request (an earlier attempt,
 * another game, or a player who logged out since) is ignored; a 401 shows the player as
 * logged out.
 */
export function useMyScores(modeId?: string) {
  const { state, sessionExpired } = useAuth();
  const api = useRoundsApi();
  const username = state.status === 'user' ? state.user.username : null;
  // Bumped by "Try again": a new request, so the list loads again.
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<ScoresLoad | null>(null);
  const [more, setMore] = useState<MoreLoad | null>(null);
  const rowsRef = useRef<HTMLTableSectionElement>(null);
  // The row to focus once "Show more" has added it: the first new one.
  const focusRow = useRef<number | null>(null);
  // Goes up whenever a load of the list ends (logging out, "Try again", leaving the
  // page), so a "Show more" answer from before is ignored: a late 401 would otherwise
  // log out a player who has logged in again since.
  const loadEpoch = useRef(0);

  const request = username === null ? null : JSON.stringify([username, modeId ?? null, attempt]);
  useEffect(() => {
    if (request === null) return;
    let current = true;
    void Promise.allSettled([
      api.listMine(modeId === undefined ? {} : { modeId }),
      api.bests(),
    ]).then(([page, bests]) => {
      if (!current) return;
      // The session ended on the server: show the player as logged out (and the login
      // prompt) instead of an error that trying again can't fix.
      if ([page, bests].some((r) => r.status === 'rejected' && isLoggedOut(r.reason))) {
        sessionExpired();
        return;
      }
      if (page.status === 'rejected') {
        setLoaded({ request, status: 'error', unreachable: isUnreachable(page.reason) });
        return;
      }
      setLoaded({
        request,
        status: 'ready',
        ...page.value,
        // Never more than loaded: "Show more" counts from the rows on the page.
        shown: Math.min(ROUNDS_STEP, page.value.rounds.length),
        bests: bests.status === 'fulfilled' ? bests.value : null,
      });
    });
    return () => {
      current = false;
      loadEpoch.current += 1;
    };
  }, [api, request, modeId, sessionExpired]);

  const result = loaded?.request === request ? loaded : null;
  const moreState = more?.request === request ? more : null;

  useEffect(() => {
    if (focusRow.current === null) return;
    // "Show more" may be gone (the last rounds): keep the player's place on the new rows.
    rowsRef.current?.rows[focusRow.current]?.focus();
    focusRow.current = null;
  }, [result]);

  const canShowMore =
    result?.status === 'ready' && (result.shown < result.rounds.length || result.next !== null);

  function showMore() {
    if (result?.status !== 'ready' || !canShowMore) return;
    if (moreState?.status === 'loading') return;
    const { request: forRequest, next: before, shown } = result;
    // Enough loaded already: just show them.
    if (shown + ROUNDS_STEP <= result.rounds.length || before === null) {
      focusRow.current = shown;
      setLoaded({ ...result, shown: Math.min(shown + ROUNDS_STEP, result.rounds.length) });
      setMore(null);
      return;
    }
    const epoch = loadEpoch.current;
    setMore({ request: forRequest, status: 'loading' });
    api.listMine(modeId === undefined ? { before } : { before, modeId }).then(
      (page) => {
        if (loadEpoch.current !== epoch) return;
        focusRow.current = shown;
        // Only onto the page it continues: never twice, never another player's list.
        setLoaded((prev) => {
          if (prev?.request !== forRequest || prev.status !== 'ready' || prev.next !== before) {
            return prev;
          }
          const rounds = [...prev.rounds, ...page.rounds];
          return {
            ...prev,
            rounds,
            next: page.next,
            shown: Math.min(prev.shown + ROUNDS_STEP, rounds.length),
          };
        });
        setMore(null);
      },
      (error: unknown) => {
        if (loadEpoch.current !== epoch) return;
        if (isLoggedOut(error)) {
          sessionExpired();
          return;
        }
        setMore({ request: forRequest, status: 'error', unreachable: isUnreachable(error) });
      },
    );
  }

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  return {
    authStatus: state.status,
    result,
    more: moreState,
    canShowMore,
    showMore,
    retry,
    rowsRef,
  };
}

const isLoggedOut = (error: unknown) => error instanceof ApiError && error.status === 401;

const isUnreachable = (error: unknown) => error instanceof ApiError && !error.reachedApi;
