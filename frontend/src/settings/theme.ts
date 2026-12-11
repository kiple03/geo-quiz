import { useSyncExternalStore } from 'react';
import { storedChoice } from './storedChoice';

/**
 * The theme setting (ADR 0020): `day` (the default: the atlas as designed), `night`, or
 * `device` (follow the device's colour scheme). Chosen on the settings page (ADR 0026),
 * kept in this browser (`storedChoice`).
 *
 * CSS reads it from `data-theme="day|night|device"` on <html>, and follows the device
 * itself for `device`, so nothing here watches the device. An inline script in
 * `index.html` sets the same attribute before the first paint (no flash of day); keep
 * its key and values in step with these.
 *
 * The browser's bar follows it too (ADR 0031): `index.html` has two `theme-color` tags,
 * one for a light and one for a dark device, which get the paper's colour for the
 * setting (the same inline script sets them first).
 */
export type ThemeChoice = 'day' | 'night' | 'device';

export const THEME_CHOICES: readonly ThemeChoice[] = ['day', 'night', 'device'];

export const THEME_STORAGE_KEY = 'geoquiz.theme';

const setting = storedChoice(THEME_STORAGE_KEY, THEME_CHOICES, 'day', applyToDocument);

export const readThemeChoice = setting.read;

export const saveThemeChoice = setting.save;

/** The paper (`--color-paper`) the browser's bar is painted in; also in `index.html`. */
export const THEME_COLORS = { day: '#ebe1c8', night: '#2b271e' } as const;

function applyToDocument() {
  const choice = readThemeChoice();
  document.documentElement.dataset.theme = choice;
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    const night =
      choice === 'night' || (choice === 'device' && meta.getAttribute('media')?.includes('dark'));
    meta.content = night ? THEME_COLORS.night : THEME_COLORS.day;
  }
}

/**
 * Sets `data-theme` on <html> and keeps it current when the setting changes (also in
 * another tab). Call once at startup; the returned function stops listening (for tests).
 */
export function startThemeSetting(): () => void {
  applyToDocument();
  return setting.listenToOtherTabs();
}

export interface Theme {
  choice: ThemeChoice;
  setChoice: (choice: ThemeChoice) => void;
}

export function useTheme(): Theme {
  const choice = useSyncExternalStore(setting.subscribe, readThemeChoice, readThemeChoice);
  return { choice, setChoice: saveThemeChoice };
}
