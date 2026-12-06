import { useSyncExternalStore } from 'react';

/**
 * The theme setting (ADR 0020): `day` (the default: the atlas as designed), `night`, or
 * `device` (follow the device's colour scheme). Kept in this browser's localStorage, so
 * it works without an account; where storage is blocked, it is kept for the rest of the
 * visit only.
 *
 * CSS reads it from `data-theme="day|night|device"` on <html>, and follows the device
 * itself for `device`, so nothing here watches the device. An inline script in
 * `index.html` sets the same attribute before the first paint (no flash of day); keep
 * its key and values in step with these.
 */
export type ThemeChoice = 'day' | 'night' | 'device';

export const THEME_CHOICES: readonly ThemeChoice[] = ['day', 'night', 'device'];

export const THEME_STORAGE_KEY = 'geoquiz.theme';

const listeners = new Set<() => void>();

// The last choice made in this visit, for when localStorage can't be used (blocked, or
// full: then it may still hold an older choice).
let choiceThisVisit: ThemeChoice = 'day';
let storageFailed = false;

function isChoice(value: unknown): value is ThemeChoice {
  return THEME_CHOICES.includes(value as ThemeChoice);
}

export function readThemeChoice(): ThemeChoice {
  if (storageFailed) return choiceThisVisit;
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    return isChoice(stored) ? stored : 'day';
  } catch {
    // Storage blocked (e.g. site data turned off): the choice made in this visit.
    return choiceThisVisit;
  }
}

function applyToDocument() {
  document.documentElement.dataset.theme = readThemeChoice();
}

function notify() {
  applyToDocument();
  for (const listener of listeners) listener();
}

export function saveThemeChoice(choice: ThemeChoice) {
  choiceThisVisit = choice;
  try {
    if (choice === 'day') localStorage.removeItem(THEME_STORAGE_KEY);
    else localStorage.setItem(THEME_STORAGE_KEY, choice);
    storageFailed = false;
  } catch {
    // readThemeChoice now gives choiceThisVisit.
    storageFailed = true;
  }
  notify();
}

function onStorage(event: StorageEvent) {
  if (event.key !== THEME_STORAGE_KEY && event.key !== null) return;
  // Another tab could write it, so storage holds the newest choice again.
  storageFailed = false;
  notify();
}

/**
 * Sets `data-theme` on <html> and keeps it current when the setting changes (also in
 * another tab). Call once at startup; the returned function stops listening (for tests).
 */
export function startThemeSetting(): () => void {
  applyToDocument();
  window.addEventListener('storage', onStorage);
  return () => window.removeEventListener('storage', onStorage);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export interface Theme {
  choice: ThemeChoice;
  setChoice: (choice: ThemeChoice) => void;
}

export function useTheme(): Theme {
  const choice = useSyncExternalStore(subscribe, readThemeChoice, readThemeChoice);
  return { choice, setChoice: saveThemeChoice };
}
