import { waitFor } from '@testing-library/react';
import { renderApp } from '../test/renderApp';

/** Every route's tab title (ADR 0031): the page's heading, then the site. */
describe('page titles', () => {
  it.each([
    ['/', 'Geo Quiz — An atlas of the world’s countries, capitals and flags'],
    ['/games/map-click', 'Find the country — Geo Quiz'],
    ['/games/map-click?region=europe&answer=type', 'Find the country · Europe · typing — Geo Quiz'],
    ['/games/capital?region=africa', 'Name the capital · Africa — Geo Quiz'],
    ['/play/map-click?region=europe', 'Find the country · Europe — Geo Quiz'],
    ['/play/flag-name?region=europe&region=africa', 'Name the flag · Africa, Europe — Geo Quiz'],
    ['/leaderboard/capital?region=europe', 'Leaderboard · Name the capital · Europe — Geo Quiz'],
    [
      '/leaderboard/capital?region=europe&territories=on',
      'Leaderboard · Name the capital · Europe · with territories — Geo Quiz',
    ],
    // Several regions are on no board, so the title doesn't name them.
    [
      '/leaderboard/map-click?region=europe&region=africa',
      'Leaderboard · Find the country — Geo Quiz',
    ],
    ['/leaderboard/nothing', 'Leaderboard — Geo Quiz'],
    ['/settings', 'Settings — Geo Quiz'],
    ['/login', 'Log in — Geo Quiz'],
    ['/register', 'Register — Geo Quiz'],
    ['/forgot-password', 'Forgot your password? — Geo Quiz'],
    ['/reset-password', 'Set a new password — Geo Quiz'],
    ['/confirm-email', 'Confirm your email address — Geo Quiz'],
    ['/nowhere', 'Off the map — Geo Quiz'],
    ['/games/nothing', 'Off the map — Geo Quiz'],
    ['/play/nothing', 'Off the map — Geo Quiz'],
  ])('%s is titled “%s”', async (path, title) => {
    renderApp(path);
    await waitFor(() => expect(document.title).toBe(title));
  });

  it.each([
    ['/scores', 'My scores — Geo Quiz'],
    ['/scores/flag-pick', 'Pick the flag · My scores — Geo Quiz'],
    ['/scores/rounds', 'All rounds · My scores — Geo Quiz'],
    ['/scores/rounds?mode=capital', 'All rounds · Name the capital · My scores — Geo Quiz'],
    ['/account', 'Account — Geo Quiz'],
  ])('%s is titled “%s” for a player', async (path, title) => {
    renderApp(path, { auth: { getSession: () => Promise.resolve({ username: 'Ann' }) } });
    await waitFor(() => expect(document.title).toBe(title));
  });
});
