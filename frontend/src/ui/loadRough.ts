import { loadOnce } from './lazy';

/**
 * Rough.js's generator, loaded on first use in its own chunk (the game never waits for
 * it), for the hand-drawn things: the highlighter and the home tiles' borders.
 */
export const loadRoughGenerator = loadOnce(() =>
  import('roughjs/bin/generator').then((m) => new m.RoughGenerator()),
);
