import { waitFor } from '@testing-library/react';
import { renderApp } from '../test/renderApp';

/** Every route's tab title (ADR 0031): the page's heading, then the site. */
describe('page titles', () => {
  it.each([
    ['/', 'Paper Globe — An atlas of the world’s countries, capitals and flags'],
    ['/games/map-click', 'Find the country — Paper Globe'],
    [
      '/games/map-click?region=europe&answer=type',
      'Find the country · Europe · typing — Paper Globe',
    ],
    ['/games/capital?region=africa', 'Name the capital · Africa — Paper Globe'],
    ['/play/map-click?region=europe', 'Find the country · Europe — Paper Globe'],
    ['/play/flag-name?region=europe&region=africa', 'Name the flag · Africa, Europe — Paper Globe'],
    ['/leaderboard/capital?region=europe', 'Leaderboard · Name the capital · Europe — Paper Globe'],
    // ADR 0046: an old link with territories is the board without.
    [
      '/leaderboard/capital?region=europe&territories=on',
      'Leaderboard · Name the capital · Europe — Paper Globe',
    ],
    ['/leaderboard', 'Leaderboards — Paper Globe'],
    // Several regions are on no board, so the title doesn't name them.
    [
      '/leaderboard/map-click?region=europe&region=africa',
      'Leaderboard · Find the country — Paper Globe',
    ],
    ['/leaderboard/nothing', 'Leaderboard — Paper Globe'],
    ['/settings', 'Settings — Paper Globe'],
    ['/voyage', 'Daily voyage — Paper Globe'],
    ['/privacy', 'Privacy — Paper Globe'],
    ['/login', 'Log in — Paper Globe'],
    ['/register', 'Register — Paper Globe'],
    ['/forgot-password', 'Forgot your password? — Paper Globe'],
    ['/reset-password', 'Set a new password — Paper Globe'],
    ['/confirm-email', 'Confirm your email address — Paper Globe'],
    ['/games/a-to-z', 'A to Z — Paper Globe'],
    ['/play/a-to-z?letter=A', 'A to Z · A — Paper Globe'],
    // A collection has no leaderboard (ADR 0077).
    ['/leaderboard/a-to-z', 'Leaderboard — Paper Globe'],
    ['/games/find-the-city?region=asia', 'Find the city · Asia · Easy — Paper Globe'],
    ['/play/find-the-city?level=hard', 'Find the city · Hard — Paper Globe'],
    ['/leaderboard/find-the-city', 'Leaderboard — Paper Globe'],
    ['/games/overland?length=long', 'Overland · Long — Paper Globe'],
    ['/play/overland', 'Overland · Medium — Paper Globe'],
    ['/leaderboard/overland', 'Leaderboard — Paper Globe'],
    ['/nowhere', 'Off the map — Paper Globe'],
    ['/games/nothing', 'Off the map — Paper Globe'],
    ['/play/nothing', 'Off the map — Paper Globe'],
  ])('%s is titled “%s”', async (path, title) => {
    renderApp(path);
    await waitFor(() => expect(document.title).toBe(title));
  });

  it.each([
    ['/scores', 'My scores — Paper Globe'],
    ['/scores/flag-pick', 'Pick the flag · My scores — Paper Globe'],
    ['/scores/rounds', 'All rounds · My scores — Paper Globe'],
    ['/scores/rounds?mode=capital', 'All rounds · Name the capital · My scores — Paper Globe'],
    ['/account', 'Account — Paper Globe'],
    ['/me', 'Discoveries — Paper Globe'],
  ])('%s is titled “%s” for a player', async (path, title) => {
    renderApp(path, { auth: { getSession: () => Promise.resolve({ username: 'Ann' }) } });
    await waitFor(() => expect(document.title).toBe(title));
  });
});
