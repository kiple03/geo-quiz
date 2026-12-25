import { useCallback, useEffect, useState } from 'react';

export type Loaded<T> = { status: 'ready'; value: T } | { status: 'error'; error: unknown };

interface Answer<T> {
  /** The request it answers. */
  load: () => Promise<T>;
  attempt: number;
  loaded: Loaded<T>;
}

/**
 * Loads what `load` asks for, again whenever `load` changes (keep it with `useCallback`) or on
 * `retry`; null asks for nothing. An answer to an earlier request is never `result`, but the
 * last thing that arrived stays in `last`, to show while the next one loads.
 */
export function useLoad<T>(load: (() => Promise<T>) | null): {
  result: Loaded<T> | null;
  last: Loaded<T> | null;
  retry: () => void;
} {
  const [attempt, setAttempt] = useState(0);
  const [answer, setAnswer] = useState<Answer<T> | null>(null);
  useEffect(() => {
    if (!load) return;
    let current = true;
    load().then(
      (value) => {
        if (current) setAnswer({ load, attempt, loaded: { status: 'ready', value } });
      },
      (error: unknown) => {
        if (current) setAnswer({ load, attempt, loaded: { status: 'error', error } });
      },
    );
    return () => {
      current = false;
    };
  }, [load, attempt]);
  const answered = answer?.load === load && answer?.attempt === attempt;
  return {
    result: answered ? answer.loaded : null,
    last: answer?.loaded ?? null,
    retry: useCallback(() => setAttempt((n) => n + 1), []),
  };
}
