import { useEffect, useState } from 'react';
import type { VoyageState } from './useVoyage';

const KEY = 'geo-quiz.voyageHere';
const HERE = 'yes';
/** The voyage's day, which begins at midnight in Oslo: from the next one on there may be a voyage. */
const noneToday = () =>
  `none ${new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Oslo' })}`;

/** Whether the site had a voyage when last asked; undefined: not known, or not for today. */
function lastKnown(): boolean | undefined {
  try {
    const noted = localStorage.getItem(KEY);
    if (noted === HERE) return true;
    return noted === noneToday() ? false : undefined;
  } catch {
    return undefined;
  }
}

function note(here: boolean): void {
  try {
    localStorage.setItem(KEY, here ? HERE : noneToday());
  } catch {
    // No storage: the page waits for the answer again next time.
  }
}

/** With an answer that takes longer the page goes on, with room for the voyage. */
const PATIENCE_MS = 1500;

/**
 * Whether a page keeps a place for the voyage, so that nothing moves once the server has
 * answered. `settled` is false while neither the answer nor an earlier one is known: what comes
 * after the place should not be seen yet.
 */
export function useVoyagePlace(status: VoyageState['status']): {
  here: boolean;
  settled: boolean;
} {
  const [known] = useState(lastKnown);
  const [waited, setWaited] = useState(false);
  const answer = status === 'ready' ? true : status === 'none' ? false : undefined;
  useEffect(() => {
    if (answer !== undefined) note(answer);
  }, [answer]);
  const settled = status !== 'loading' || known !== undefined || waited;
  useEffect(() => {
    if (settled) return;
    const timer = setTimeout(() => setWaited(true), PATIENCE_MS);
    return () => clearTimeout(timer);
  }, [settled]);
  return { here: answer ?? known ?? true, settled };
}
