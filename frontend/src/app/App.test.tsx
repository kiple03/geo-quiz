import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AnswerMethod } from '../game/engine/types';
import { gameGroups, games, isOwnGame } from '../game/games';
import { fixtureCountries } from '../test/fixtures';
import { renderApp } from '../test/renderApp';

describe('App routing', () => {
  it('shows the home page with a tile per game', () => {
    renderApp('/');
    expect(screen.getByRole('heading', { level: 1, name: 'Paper Globe' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /find the country/i })).toHaveAttribute(
      'href',
      '/games/map-click',
    );
  });

  it('offers a region that applies to every game link', async () => {
    const user = userEvent.setup();
    renderApp('/');
    const link = () => screen.getByRole('link', { name: /find the country/i });
    expect(screen.getByRole('radio', { name: 'Whole world' })).toBeChecked();

    await user.click(screen.getByRole('radio', { name: 'Africa' }));
    expect(screen.getByRole('radio', { name: 'Africa' })).toBeChecked();
    expect(link()).toHaveAttribute('href', '/games/map-click?region=africa');

    await user.click(screen.getByRole('radio', { name: 'Whole world' }));
    expect(link()).toHaveAttribute('href', '/games/map-click');
  });

  it('keeps focus on the chosen region, so the arrow keys go on to the next', async () => {
    const user = userEvent.setup();
    renderApp('/');

    await user.click(screen.getByRole('radio', { name: 'Africa' }));
    expect(screen.getByRole('radio', { name: 'Africa' })).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: 'Americas' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Americas' })).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: 'Asia' })).toBeChecked();
  });

  it('reads the chosen region from its URL, e.g. after "Back to menu"', () => {
    renderApp('/?region=asia');
    expect(screen.getByRole('radio', { name: 'Asia' })).toBeChecked();
    expect(screen.getByRole('link', { name: /find the country/i })).toHaveAttribute(
      'href',
      '/games/map-click?region=asia',
    );
  });

  it('keeps the territories setting from a start screen, also when the region changes', async () => {
    const user = userEvent.setup();
    renderApp('/?region=asia&territories=on');
    await user.click(screen.getByRole('radio', { name: 'Europe' }));
    expect(screen.getByRole('link', { name: /find the country/i })).toHaveAttribute(
      'href',
      '/games/map-click?region=europe&territories=on',
    );
  });

  it('keeps several regions from a link, with no single one checked', () => {
    renderApp('/?region=africa&region=asia');
    const regions = screen.getByRole('group', { name: 'Pick a region' });
    for (const radio of within(regions).getAllByRole('radio')) expect(radio).not.toBeChecked();
    expect(screen.getByRole('link', { name: /find the country/i })).toHaveAttribute(
      'href',
      '/games/map-click?region=africa&region=asia',
    );
  });

  it('has a tile per game, both directions of a question on one (backlog item 7)', () => {
    renderApp('/');
    const tiles = screen
      .getAllByRole('link')
      .filter((link) => link.getAttribute('href')?.startsWith('/games/'));
    expect(tiles.map((tile) => tile.getAttribute('href'))).toEqual(
      games.map((game) => `/games/${isOwnGame(game) ? game.page : game.modes[0].id}`),
    );
    for (const { group } of gameGroups) {
      expect(screen.getByRole('heading', { level: 2, name: group.label })).toBeInTheDocument();
    }
  });

  it("shows a tile's best in the chosen region, over its questions and answer methods", async () => {
    const user = userEvent.setup();
    const round = (modeId: string, method: AnswerMethod, regions: string[], score: number) => ({
      modeId,
      method,
      regions,
      territories: false,
      played: 1,
      perfect: 0,
      best: {
        id: `${modeId}${score}`,
        modeId,
        method,
        regions,
        territories: false,
        score,
        total: 10,
        startedAt: 0,
        finishedAt: 30_000,
        durationMs: 30_000,
        savedAt: 1,
      },
    });
    renderApp('/?region=europe', {
      auth: { getSession: () => Promise.resolve({ username: 'Ann' }) },
      rounds: {
        bests: () =>
          Promise.resolve([
            round('capital', 'pick', ['Europe'], 6),
            round('capital-country', 'type', ['Europe'], 9),
            round('capital', 'pick', [], 10),
            // With territories: another setting, not this page's (ADR 0027).
            { ...round('capital', 'pick', ['Europe'], 10), territories: true },
          ]),
      },
    });
    const capitals = await screen.findByRole('link', { name: /capitals/i });
    expect(await within(capitals).findByText('Best 9 of 10 in 0:30.0')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Flags/ })).toHaveTextContent('Not played here yet');

    await user.click(screen.getByRole('radio', { name: 'Whole world' }));
    expect(capitals).toHaveTextContent('Best 10 of 10 in 0:30.0');
  });

  it('keeps the region when going back to the menu via the header', () => {
    renderApp('/play/map-click?region=europe&foo=bar');
    expect(screen.getByRole('link', { name: 'Paper Globe' })).toHaveAttribute(
      'href',
      '/?region=europe',
    );
  });

  it('opens the game screen from the menu and goes back via the header', async () => {
    const user = userEvent.setup();
    renderApp('/');

    await user.click(screen.getByRole('link', { name: /find the country/i }));
    expect(screen.getByRole('heading', { name: 'Find the country' })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Paper Globe' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Paper Globe' })).toBeInTheDocument();
  });

  it('shows the off-the-map page for an unknown game, with contour paper', () => {
    const { container } = renderApp('/play/does-not-exist');
    expect(screen.getByRole('heading', { level: 1, name: 'Off the map' })).toBeInTheDocument();
    expect(screen.getByText(/^There is no game called/)).toHaveTextContent(
      'There is no game called “does-not-exist”.',
    );
    expect(container.querySelector('.app-sheet > .contour-paper')).not.toBeNull();
  });

  it('shows the off-the-map page for unknown paths, with the way back', async () => {
    const user = userEvent.setup();
    const { container } = renderApp('/some/where');
    expect(screen.getByRole('heading', { level: 1, name: 'Off the map' })).toBeInTheDocument();
    expect(screen.getByText(/^There is no page at/)).toHaveTextContent(
      'There is no page at /some/where.',
    );
    // The motif is decoration.
    expect(container.querySelector('.edge')).toHaveAttribute('aria-hidden', 'true');

    await user.click(screen.getByRole('link', { name: 'Back to the atlas' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Paper Globe' })).toBeInTheDocument();
  });
});

describe('Game screen data loading', () => {
  it('shows a loading state, then the loaded data', async () => {
    renderApp('/play/map-click');
    expect(screen.getByRole('status')).toHaveTextContent(/loading/i);
    expect(await screen.findByRole('application', { name: 'World map' })).toBeInTheDocument();
  });

  it('shows the error and recovers when "Try again" succeeds', async () => {
    const user = userEvent.setup();
    const countries = vi
      .fn()
      .mockRejectedValueOnce(new Error('Could not load countries.json (HTTP 500)'))
      .mockResolvedValue(fixtureCountries);
    renderApp('/play/map-click', { loaders: { countries } });

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Could not load countries.json (HTTP 500)');

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('application', { name: 'World map' })).toBeInTheDocument();
    expect(countries).toHaveBeenCalledTimes(2);
  });
});
