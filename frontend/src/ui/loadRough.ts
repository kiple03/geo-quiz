import { loadOnce } from './lazy';

/**
 * Rough.js's generator, loaded on first use in its own chunk (the game never waits for
 * it), for the hand-drawn things: the marks of `Ink`, the home tiles' borders and
 * pictures, and the region book.
 */
export const loadRoughGenerator = loadOnce(() =>
  import('roughjs/bin/generator').then((m) => new m.RoughGenerator()),
);
