import { screen, within } from '@testing-library/react';
import type { AuthApi } from '../../data/auth';
import type { FillBoard, SavedFill } from '../../data/fillResults';
import { renderApp } from '../../test/renderApp';

const ann: Partial<AuthApi> = { getSession: () => Promise.resolve({ username: 'Ann' }) };
const T0 = Date.parse('2026-12-03T10:00:00Z');

const game = (overrides: Partial<SavedFill>): SavedFill => ({
  id: 'g1',
  region: null,
  hard: false,
  found: 176,
  total: 197,
  durationMs: 980_000,
  startedAt: T0,
  finishedAt: T0 + 980_000,
  savedAt: T0 + 980_000,
  ...overrides,
});

describe('Fill the map’s scores and board', () => {
  it('shows the best per region, normal and hard, then the maps played', async () => {
    const world = game({});
    const europe = game({ id: 'g2', region: 'Europe', hard: true, found: 40, total: 47 });
    renderApp('/scores/fill-the-map', {
      auth: ann,
      fill: {
        bests: () =>
          Promise.resolve([
            { region: null, hard: false, played: 2, full: 0, best: world },
            { region: 'Europe', hard: true, played: 1, full: 0, best: europe },
          ]),
        listMine: () => Promise.resolve({ results: [europe, world], next: null }),
      },
    });
    const sheet = await screen.findByRole('table', { name: /best map per region/ });
    const rows = within(sheet).getAllByRole('row');
    expect(rows[1]).toHaveTextContent('Whole world');
    expect(rows[1]).toHaveTextContent('16:20176 of 197');
    expect(within(sheet).getByRole('row', { name: /Europe/ })).toHaveTextContent('16:2040 of 47');
    expect(screen.getByText(/3 maps played/)).toBeInTheDocument();
    const maps = screen.getByRole('table', { name: 'Maps' });
    expect(within(maps).getAllByRole('row')[1]).toHaveTextContent('Europe · Hard40 / 47');
  });

  it('shows the board of the whole world, with the player’s own row', async () => {
    const board: FillBoard = {
      entries: [
        { rank: 1, username: 'Bo', found: 197, total: 197, durationMs: 1_200_000, savedAt: T0 },
        { rank: 2, username: 'Ann', found: 176, total: 197, durationMs: 980_000, savedAt: T0 },
      ],
      you: null,
      players: 2,
    };
    renderApp('/leaderboard/fill-the-map', {
      auth: ann,
      fill: { board: () => Promise.resolve(board) },
    });
    const table = await screen.findByRole('table', { name: 'Fill the map: Whole world' });
    const rows = within(table).getAllByRole('row');
    expect(rows[1]).toHaveTextContent('Bo197 / 197');
    expect(rows[2]).toHaveTextContent('Ann (you)176 / 197');
    // ADR 0046: no Game chips; the first page is for that.
    expect(screen.getByRole('link', { name: '← All leaderboards' })).toHaveAttribute(
      'href',
      '/leaderboard',
    );
  });
});
