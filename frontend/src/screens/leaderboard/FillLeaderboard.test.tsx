import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AuthApi } from '../../data/auth';
import type { FillBoard, FillResultsApi } from '../../data/fillResults';
import { renderApp } from '../../test/renderApp';

const ann: Partial<AuthApi> = { getSession: () => Promise.resolve({ username: 'Ann' }) };
const T0 = Date.parse('2026-12-03T10:00:00Z');

const world: FillBoard = {
  entries: [
    { rank: 1, username: 'Bo', found: 197, total: 197, durationMs: 1_200_000, savedAt: T0 },
    { rank: 2, username: 'Ann', found: 176, total: 197, durationMs: 980_000, savedAt: T0 },
  ],
  you: null,
  players: 2,
};
const europe: FillBoard = {
  entries: [{ rank: 1, username: 'Cy', found: 46, total: 46, durationMs: 151_300, savedAt: T0 }],
  you: null,
  players: 1,
};

describe('FillLeaderboard (ADR 0054)', () => {
  it('shows the world’s normal board, with the player’s own row', async () => {
    renderApp('/leaderboard/fill-the-map', {
      auth: ann,
      fill: { board: () => Promise.resolve(world) },
    });
    const list = await screen.findByRole('list', { name: 'Fill the map, normal: Whole world' });
    const rows = within(list).getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent(/^1 Bo 20:00\.0$/);
    expect(rows[1]).toHaveTextContent(/^2 Ann \(you\) 176\/197 · 16:20\.0$/);
    expect(screen.getByRole('link', { name: 'All leaderboards' })).toHaveAttribute(
      'href',
      '/leaderboard',
    );
  });

  it('changes the map and the region, with the last board dimmed meanwhile', async () => {
    const user = userEvent.setup();
    let answer = () => {};
    const board = vi.fn<FillResultsApi['board']>(({ region }) =>
      region === null
        ? Promise.resolve(world)
        : new Promise((resolve) => (answer = () => resolve(europe))),
    );
    renderApp('/leaderboard/fill-the-map', { fill: { board } });
    await screen.findByRole('list', { name: /Whole world/ });

    await user.click(screen.getByRole('radio', { name: 'Hard' }));
    await screen.findByRole('list', { name: 'Fill the map, hard: Whole world' });
    expect(board).toHaveBeenLastCalledWith({ region: null, hard: true });

    await user.click(screen.getByRole('radio', { name: 'Europe' }));
    expect(board).toHaveBeenLastCalledWith({ region: 'Europe', hard: true });
    expect(screen.queryByRole('list', { name: /: / })).not.toBeInTheDocument();
    const last = document.querySelector('.leaderboard-last');
    expect(last).toHaveAttribute('inert');
    expect(last).toHaveTextContent('Bo');

    await act(async () => answer());
    const list = screen.getByRole('list', { name: 'Fill the map, hard: Europe' });
    expect(within(list).getAllByRole('listitem')[0]).toHaveTextContent('Cy 2:31.3');
    expect(document.title).toBe('Leaderboard · Fill the map · Europe · Hard — Paper Globe');
    // The start page with the same settings.
    expect(screen.getByRole('link', { name: 'Play Europe' })).toHaveAttribute(
      'href',
      '/games/fill-the-map?region=europe&map=hard',
    );
  });

  it('opens the board in the URL, and offers its game when nobody is on it', async () => {
    renderApp('/leaderboard/fill-the-map?region=asia&map=hard');
    expect(screen.getByRole('radio', { name: 'Hard' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Asia' })).toBeChecked();
    expect(await screen.findByText('Nobody is here yet.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Play Asia' })).toHaveAttribute(
      'href',
      '/games/fill-the-map?region=asia&map=hard',
    );
  });

  it('shows the player’s place on every region, of the chosen map', async () => {
    const user = userEvent.setup();
    const ranks = vi.fn<FillResultsApi['ranks']>((hard) =>
      Promise.resolve([{ region: 'Asia', rank: hard ? 3 : 12 }]),
    );
    renderApp('/leaderboard/fill-the-map', { auth: ann, fill: { ranks } });
    expect(await screen.findByText('12th')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Asia' })).toHaveAccessibleDescription('You are 12th');

    await user.click(screen.getByRole('radio', { name: 'Hard' }));
    expect(await screen.findByText('3rd')).toBeInTheDocument();
    expect(ranks.mock.calls).toEqual([[false], [true]]);
  });

  it('goes back to its card', async () => {
    const user = userEvent.setup();
    renderApp('/leaderboard/fill-the-map?region=asia&map=hard');
    await user.click(screen.getByRole('link', { name: 'All leaderboards' }));
    expect(await screen.findByRole('link', { name: 'Fill the map, all regions' })).toHaveFocus();
  });
});
