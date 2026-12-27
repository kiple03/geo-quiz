import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp } from '../../test/renderApp';
import { addFound, newFillGame, pauseClock, startClock, type FillSettings } from './fillGame';
import { keepPlayingFill, waitingFill } from './keptGame';

/** A world game left after finding Alphaland, 6:41 in. */
function leaveGame(settings: FillSettings = { region: null, hard: false }) {
  let game = startClock(newFillGame(settings, 2), 0);
  game = addFound(game, 'AAA', 1000);
  keepPlayingFill(pauseClock(game, 401_000));
}

describe('Fill the map’s start screen', () => {
  it('offers Normal and Hard, and starts the map with them', async () => {
    const user = userEvent.setup();
    renderApp('/games/fill-the-map?region=europe');
    expect(await screen.findByRole('heading', { name: 'Fill the map' })).toBeInTheDocument();
    expect(screen.getByText(/until the map is full/)).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Europe' })).toBeChecked();
    await user.click(screen.getByRole('radio', { name: 'Hard' }));
    expect(screen.getByText(/no borders to help you/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Start the map' })).toHaveAttribute(
      'href',
      '/play/fill-the-map?region=europe&map=hard',
    );
    // Another region keeps the map (ADR 0051).
    await user.click(screen.getByRole('radio', { name: 'Asia' }));
    expect(screen.getByRole('link', { name: 'Start the map' })).toHaveAttribute(
      'href',
      '/play/fill-the-map?region=asia&map=hard',
    );
  });

  it('offers to go on with a map left with these settings', async () => {
    const user = userEvent.setup();
    leaveGame();
    renderApp('/games/fill-the-map');
    expect(await screen.findByText(/Your map is waiting/)).toHaveTextContent(
      'Your map is waiting: 1 of 2 countries, 6:41.',
    );
    expect(screen.getByRole('link', { name: 'Go on with the map' })).toHaveAttribute(
      'href',
      '/play/fill-the-map',
    );
    await user.click(screen.getByRole('link', { name: 'Start a new map' }));
    expect(waitingFill(undefined)).toBeUndefined();
  });

  it('says starting drops a map left with other settings', async () => {
    leaveGame({ region: null, hard: true });
    renderApp('/games/fill-the-map');
    expect(
      await screen.findByText('Starting drops your waiting map: Whole world · Hard, 1 of 2.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Start the map' })).toBeInTheDocument();
  });

  it('is pinned on the home tile', async () => {
    leaveGame();
    renderApp('/');
    const tile = await screen.findByRole('link', { name: /Fill the map/ });
    expect(within(tile).getByText(/1 of 2/)).toBeInTheDocument();
    expect(tile).toHaveAttribute('href', '/games/fill-the-map');
  });

  it('isn’t on the home tile when it is a map of Norway’s counties', async () => {
    let game = startClock(newFillGame({ region: null, hard: false, country: 'no' }, 15), 0);
    game = addFound(game, 'NO-03', 1000);
    keepPlayingFill(pauseClock(game, 5000));
    renderApp('/');
    // It is waiting: the start page has it.
    expect(waitingFill(undefined)?.country).toBe('no');
    const tile = await screen.findByRole('link', { name: /Fill the map/ });
    expect(within(tile).queryByText(/of 15/)).not.toBeInTheDocument();
  });
});
