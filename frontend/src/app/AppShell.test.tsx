import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { AuthProvider } from '../auth/AuthProvider';
import { GameDataProvider } from '../data/GameDataProvider';
import { fakeAuthApi, fixtureLoaders } from '../test/fixtures';
import { renderApp } from '../test/renderApp';
import AppShell from './AppShell';

let crash = false;

/** A home screen that crashes while `crash` is set. */
function FlakyHome() {
  if (crash) throw new Error('Boom');
  return <h1>Home works</h1>;
}

afterEach(() => {
  crash = false;
  vi.restoreAllMocks();
});

describe('AppShell error handling', () => {
  it('recovers from a crash on "/" via "Back to the atlas", although the path stays the same', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const user = userEvent.setup();
    crash = true;
    render(
      <GameDataProvider loaders={fixtureLoaders}>
        <AuthProvider api={fakeAuthApi()}>
          <MemoryRouter initialEntries={['/']}>
            <Routes>
              <Route element={<AppShell />}>
                <Route index element={<FlakyHome />} />
              </Route>
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </GameDataProvider>,
    );
    expect(screen.getByRole('heading', { name: 'Run aground' })).toBeInTheDocument();

    crash = false;
    await user.click(screen.getByRole('link', { name: 'Back to the atlas' }));
    expect(screen.getByRole('heading', { name: 'Home works' })).toBeInTheDocument();
  });
});

describe('AppShell contour paper', () => {
  it.each([
    '/',
    '/account',
    '/login',
    '/no-such-page',
    // Not found too: only /play/<mode> and /games/<mode> are a game's.
    '/play',
    '/play/map-click/extra',
    '/play/no-such-game',
    '/games/no-such-game',
    // A collection's start page: a book on the atlas.
    '/games/a-to-z',
  ])('lies behind %s', (path) => {
    const { container } = renderApp(path);
    expect(container.querySelector('.app-sheet > .contour-paper')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
  });

  it.each(['/leaderboard', '/leaderboard/map-click', '/leaderboard/fill-the-map'])(
    'makes way for a sea chart on the leaderboards: %s (ADR 0063)',
    (path) => {
      const { container } = renderApp(path);
      expect(container.querySelector('.app-sheet > .sea-chart')).toHaveAttribute(
        'aria-hidden',
        'true',
      );
      expect(container.querySelector('.contour-paper')).toBeNull();
    },
  );

  it.each(['/me', '/scores'])('makes way for old paper on Discoveries: %s', (path) => {
    const { container } = renderApp(path);
    expect(container.querySelector('.app-sheet > .old-paper')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
    expect(container.querySelector('.contour-paper')).toBeNull();
  });

  it.each(['/play/map-click', '/games/map-click', '/games/flag-pick'])(
    'never lies behind a game page: %s',
    (path) => {
      const { container } = renderApp(path);
      expect(container.querySelector('.contour-paper')).toBeNull();
    },
  );
});
