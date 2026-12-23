import { createContext } from 'react';

interface IntroRequest {
  /** Another number for every press, so each one shows the intro anew. */
  intro: number;
  /** Asked for on another page, which closing the intro goes back to (ADR 0058). */
  away: boolean;
}

/** Router state for the home page when the header's folded map asks for the intro (ADR 0051). */
export const askForIntro = (away: boolean): IntroRequest => ({ intro: Date.now(), away });

/** The press that asked for the intro; undefined if none did. */
export function introAsked(state: unknown): IntroRequest | undefined {
  if (typeof state !== 'object' || state === null || !('intro' in state)) return undefined;
  if (typeof state.intro !== 'number') return undefined;
  return { intro: state.intro, away: 'away' in state && state.away === true };
}

/** Lets the header's folded map know that the intro is open, and close it (ADR 0058). */
export const IntroContext = createContext<{
  /** Closes the open intro; null while none is. */
  close: (() => void) | null;
  setClose: (close: (() => void) | null) => void;
}>({ close: null, setClose: () => {} });
