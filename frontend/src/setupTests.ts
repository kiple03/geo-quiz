import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { factsLoader } from './data/countryFacts';
import { detailLoaders } from './data/detail';

// How long `findBy*` and `waitFor` wait: 1 s, the default, is too short on a busy machine.
configure({ asyncUtilTimeout: 5000 });

// A round kept for saving after logging in (game/pendingRound), or a setting (theme,
// animations, speedrun: settings/), must not leak into the next test.
afterEach(() => {
  // First: a round or map left unfinished is kept when its page goes.
  cleanup();
  sessionStorage.clear();
  localStorage.clear();
  delete document.documentElement.dataset.motion;
  delete document.documentElement.dataset.theme;
});

// jsdom has no canvas, and complains when asked for one: say it can't be had.
HTMLCanvasElement.prototype.getContext = () => null;

// No map detail in tests (ADR 0042), and no facts: the map keeps its own shapes. A test that wants
// detail spies on these loaders itself.
beforeEach(() => {
  vi.spyOn(detailLoaders, 'index').mockRejectedValue(new Error('No map detail in tests'));
  vi.spyOn(factsLoader, 'country').mockRejectedValue(new Error('No facts in tests'));
  vi.spyOn(detailLoaders, 'file').mockRejectedValue(new Error('No map detail in tests'));
});
