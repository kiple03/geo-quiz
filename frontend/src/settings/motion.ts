import { useSyncExternalStore } from 'react';
import { storedChoice } from './storedChoice';

/**
 * The animation setting (ADR 0018, Motion): the one place that says whether to
 * animate. `device` (the default) follows the device's reduced-motion preference.
 * Chosen on the settings page (ADR 0026), kept in this browser (`storedChoice`).
 *
 * CSS reads it from `data-motion="on|off"` on <html>; d3 code asks `motionEnabled()`;
 * React components use `useMotion()`.
 */
export type MotionChoice = 'device' | 'on' | 'off';

export const MOTION_CHOICES: readonly MotionChoice[] = ['device', 'on', 'off'];

const REDUCE_QUERY = '(prefers-reduced-motion: reduce)';

const setting = storedChoice('geoquiz.motion', MOTION_CHOICES, 'device', applyToDocument);

// Also told when the device's preference changes.
const deviceListeners = new Set<() => void>();

export const readMotionChoice = setting.read;

export const saveMotionChoice = setting.save;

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

function onDeviceChange() {
  applyToDocument();
  for (const listener of deviceListeners) listener();
}

/**
 * Sets `data-motion` on <html> and keeps it current: when the setting changes (also in
 * another tab) or the device's preference does. Call once at startup; the returned
 * function stops listening (for tests).
 */
export function startMotionSetting(): () => void {
  applyToDocument();
  const query = reduceQuery();
  query?.addEventListener('change', onDeviceChange);
  const stopTabs = setting.listenToOtherTabs();
  return () => {
    query?.removeEventListener('change', onDeviceChange);
    stopTabs();
  };
}

function subscribe(listener: () => void) {
  deviceListeners.add(listener);
  const stop = setting.subscribe(listener);
  return () => {
    deviceListeners.delete(listener);
    stop();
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
