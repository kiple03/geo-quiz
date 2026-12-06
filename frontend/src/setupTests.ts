import '@testing-library/jest-dom/vitest';

// A round kept for saving after logging in (game/pendingRound), or the animation
// setting (settings/motion), must not leak into the next test.
afterEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  delete document.documentElement.dataset.motion;
});
