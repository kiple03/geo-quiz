import { useSyncExternalStore } from 'react';

/**
 * The animation setting (ADR 0018, Motion): the one place that says whether to
 * animate. `device` (the default) follows the device's reduced-motion preference.
 * Kept in this browser's localStorage, so it works without an account; where storage is
 * blocked, it is kept for the rest of the visit only.
 *
 * CSS reads it from `data-motion="on|off"` on <html>; d3 code asks `motionEnabled()`;
 * React components use `useMotion()`.
 */
export type MotionChoice = 'device' | 'on' | 'off';

export const MOTION_CHOICES: readonly MotionChoice[] = ['device', 'on', 'off'];

const STORAGE_KEY = 'geoquiz.motion';
const REDUCE_QUERY = '(prefers-reduced-motion: reduce)';

const listeners = new Set<() => void>();

// The last choice made in this visit, for when localStorage can't be used (blocked, or
// full: then it may still hold an older choice).
let choiceThisVisit: MotionChoice = 'device';
let storageFailed = false;

function isChoice(value: unknown): value is MotionChoice {
  return MOTION_CHOICES.includes(value as MotionChoice);
}

export function readMotionChoice(): MotionChoice {
  if (storageFailed) return choiceThisVisit;
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return isChoice(stored) ? stored : 'device';
  } catch {
    // Storage blocked (e.g. site data turned off): the choice made in this visit.
    return choiceThisVisit;
  }
}

function reduceQuery(): MediaQueryList | null {
  // jsdom has no matchMedia: no animation there keeps tests synchronous.
  return typeof window.matchMedia === 'function' ? window.matchMedia(REDUCE_QUERY) : null;
}

/** Whether the device asks for less motion (true where it can't be asked). */
export function deviceReducesMotion(): boolean {
  return reduceQuery()?.matches ?? true;
}

/** Whether to animate now, from the setting and the device. */
export function motionEnabled(): boolean {
  const choice = readMotionChoice();
  if (choice === 'device') return !deviceReducesMotion();
  return choice === 'on';
}

function applyToDocument() {
  document.documentElement.dataset.motion = motionEnabled() ? 'on' : 'off';
}

function notify() {
  applyToDocument();
  for (const listener of listeners) listener();
}

export function saveMotionChoice(choice: MotionChoice) {
  choiceThisVisit = choice;
  try {
    if (choice === 'device') localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, choice);
    storageFailed = false;
  } catch {
    // readMotionChoice now gives choiceThisVisit.
    storageFailed = true;
  }
  notify();
}

function onStorage(event: StorageEvent) {
  if (event.key !== STORAGE_KEY && event.key !== null) return;
  // Another tab could write it, so storage holds the newest choice again.
  storageFailed = false;
  notify();
}

/**
 * Sets `data-motion` on <html> and keeps it current: when the setting changes (also in
 * another tab) or the device's preference does. Call once at startup; the returned
 * function stops listening (for tests).
 */
export function startMotionSetting(): () => void {
  applyToDocument();
  const query = reduceQuery();
  query?.addEventListener('change', notify);
  window.addEventListener('storage', onStorage);
  return () => {
    query?.removeEventListener('change', notify);
    window.removeEventListener('storage', onStorage);
  };
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// One string, so useSyncExternalStore sees a change only when something changed.
function snapshot(): string {
  return `${readMotionChoice()}:${motionEnabled() ? 'on' : 'off'}`;
}

export interface Motion {
  choice: MotionChoice;
  /** Whether to animate now. */
  enabled: boolean;
  setChoice: (choice: MotionChoice) => void;
}

export function useMotion(): Motion {
  const [choice, enabled] = useSyncExternalStore(subscribe, snapshot, snapshot).split(':');
  return { choice: choice as MotionChoice, enabled: enabled === 'on', setChoice: saveMotionChoice };
}
