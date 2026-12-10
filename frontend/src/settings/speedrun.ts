import { useSyncExternalStore } from 'react';
import { storedChoice } from './storedChoice';

/**
 * The speedrun setting (ADR 0026): `off` (the default: every answer waits for "Next",
 * so the player can study the map) or `on` (after a right answer the round moves on by
 * itself after `SPEEDRUN_PAUSE_MS`). Chosen on the settings page, kept in this browser
 * (`storedChoice`). It never changes a round's time, which stops while an answer shows,
 * so speedrun rounds share the leaderboards.
 */
export type SpeedrunChoice = 'off' | 'on';

export const SPEEDRUN_CHOICES: readonly SpeedrunChoice[] = ['off', 'on'];

/** How long a right answer shows before the next question, with speedrun on. */
export const SPEEDRUN_PAUSE_MS = 1000;

const setting = storedChoice('geoquiz.speedrun', SPEEDRUN_CHOICES, 'off');

export const readSpeedrunChoice = setting.read;

export const saveSpeedrunChoice = setting.save;

/** Follows a change made in another tab. Call once at startup; returns a stop. */
export const startSpeedrunSetting = setting.listenToOtherTabs;

/** A round's `autoAdvanceMs` for the setting. */
export const autoAdvanceFor = (choice: SpeedrunChoice): number | null =>
  choice === 'on' ? SPEEDRUN_PAUSE_MS : null;

export interface Speedrun {
  choice: SpeedrunChoice;
  setChoice: (choice: SpeedrunChoice) => void;
}

export function useSpeedrun(): Speedrun {
  const choice = useSyncExternalStore(setting.subscribe, readSpeedrunChoice, readSpeedrunChoice);
  return { choice, setChoice: saveSpeedrunChoice };
}
