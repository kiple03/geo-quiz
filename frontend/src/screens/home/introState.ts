/**
 * Router state for the home page when the header's "?" asks for the intro (ADR 0051).
 * Every click is another `intro`, so one during the intro starts it again.
 */
export const askForIntro = () => ({ intro: Date.now() });

/** Which click on "?" asked for the intro; undefined if none did. */
export function introAsked(state: unknown): number | undefined {
  if (typeof state !== 'object' || state === null || !('intro' in state)) return undefined;
  return typeof state.intro === 'number' ? state.intro : undefined;
}
