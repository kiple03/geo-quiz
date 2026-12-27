import type { BoardScene } from '../../data/voyage';
import { WIDE } from './wide';

const urls = import.meta.glob<string>('./scenes/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});

/** The places in a painting. */
export const LEADERS = 3;

/**
 * The leaderboard's painting: twice as wide as high for a phone, five times for a wide screen.
 * While it has fewer than three players, the free places in it are pen drawings (`sea-1.webp`).
 * `scene` null: the three on foot, as before the round.
 */
export function paintingOf(scene: BoardScene | null, players: number) {
  const free = players < LEADERS ? `-${players}` : '';
  const url = (shape: string) => urls[`./scenes/${scene ?? 'foot'}${shape}${free}.webp`];
  return { narrow: url(''), wide: url('-wide') };
}

/** The one of its pictures that this screen shows. */
export function paintingUrl(scene: BoardScene | null, players: number): string {
  const { narrow, wide } = paintingOf(scene, players);
  return window.matchMedia?.(WIDE).matches ? wide : narrow;
}
