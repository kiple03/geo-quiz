import { useSyncExternalStore } from 'react';
import { useTheme } from '../../settings/theme';
import type { PaperColors } from './drawPaper';

const DARK_QUERY = '(prefers-color-scheme: dark)';
// jsdom has no matchMedia.
const darkQuery = () =>
  typeof window.matchMedia === 'function' ? window.matchMedia(DARK_QUERY) : null;
const listenToDevice = (listener: () => void) => {
  const query = darkQuery();
  query?.addEventListener('change', listener);
  return () => query?.removeEventListener('change', listener);
};

/** Whether the night theme shows, chosen or the device's. */
export function useNight(): boolean {
  const { choice } = useTheme();
  const deviceDark = useSyncExternalStore(listenToDevice, () => darkQuery()?.matches ?? false);
  return choice === 'night' || (choice === 'device' && deviceDark);
}

/** The colour tokens as the canvas takes them: it knows neither variables nor light-dark(). */
export function readColors(layer: HTMLElement, night: boolean): PaperColors {
  const probe = document.createElement('i');
  layer.append(probe);
  const read = (token: string) => {
    probe.style.color = `var(${token})`;
    return getComputedStyle(probe).color;
  };
  const colors = {
    globe: read('--map-globe'),
    land: read('--color-paper'),
    border: read('--color-muted'),
    coast: read('--map-coast'),
    seaGlow: read('--map-sea-glow'),
    landGlow: read('--map-land-glow'),
    grid: read('--map-lettering'),
    stain: read('--map-stain'),
    night,
  };
  probe.remove();
  return colors;
}
