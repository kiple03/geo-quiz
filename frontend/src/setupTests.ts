import '@testing-library/jest-dom/vitest';

// A round kept for saving after logging in (game/pendingRound) must not leak into the
// next test.
afterEach(() => {
  sessionStorage.clear();
});
