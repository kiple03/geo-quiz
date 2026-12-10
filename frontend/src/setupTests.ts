import '@testing-library/jest-dom/vitest';

// A round kept for saving after logging in (game/pendingRound), or a setting (theme,
// animations, speedrun: settings/), must not leak into the next test.
afterEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  delete document.documentElement.dataset.motion;
  delete document.documentElement.dataset.theme;
});
