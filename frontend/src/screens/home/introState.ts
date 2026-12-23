import { createContext } from 'react';

/**
 * Router state for the home page when the header's folded map asks for the intro (ADR 0051).
 * Every press is another `intro`, so each one shows it anew.
 */
export const askForIntro = () => ({ intro: Date.now() });

/** Which press asked for the intro; undefined if none did. */
export function introAsked(state: unknown): number | undefined {
  if (typeof state !== 'object' || state === null || !('intro' in state)) return undefined;
  return typeof state.intro === 'number' ? state.intro : undefined;
}

/** Lets the header's folded map know that the intro is open, and close it (ADR 0058). */
export const IntroContext = createContext<{
  /** Closes the open intro; null while none is. */
  close: (() => void) | null;
  setClose: (close: (() => void) | null) => void;
}>({ close: null, setClose: () => {} });
