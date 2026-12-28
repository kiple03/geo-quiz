import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { SavedRound, SettingsBest } from '../../data/rounds';
import { fixtureCountries } from '../../test/fixtures';
import { renderApp } from '../../test/renderApp';

const startLink = () => screen.getByRole('link', { name: 'Start the round' });
const loggedIn = { getSession: () => Promise.resolve({ username: 'Ann' }) };

function best(
  settings: Pick<SettingsBest, 'modeId' | 'method' | 'regions'> &
    Partial<Pick<SettingsBest, 'territories'>>,
): SettingsBest {
  const round: SavedRound = {
    id: 'r1',
    territories: false,
    ...settings,
    score: 8,
    total: 10,
    startedAt: 0,
    finishedAt: 41_234,
    durationMs: 41_234,
    savedAt: 1,
  };
  return { ...settings, territories: round.territories, played: 3, perfect: 0, best: round };
}

describe('StartScreen (ADR 0018, Screens)', () => {
  it("shows the game's tile, what a round is like and the choices, with no Question row for a one-way game", () => {
    renderApp('/games/map-click?region=europe');
    expect(screen.getByRole('heading', { level: 1, name: 'Find the country' })).toBeInTheDocument();
    expect(screen.getByText('A country is named. Click it on the map.')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Question' })).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Clicking the map' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Europe' })).toBeChecked();
    expect(startLink()).toHaveAttribute('href', '/play/map-click?region=europe');
    expect(screen.getByRole('link', { name: 'Back to the atlas' })).toHaveAttribute(
      'href',
      '/?region=europe',
    );
  });

  it('follows the answer method: the description, the URL and the start button', async () => {
    const user = userEvent.setup();
    renderApp('/games/map-click');
    await user.click(screen.getByRole('radio', { name: 'Typing' }));
    expect(screen.getByRole('radio', { name: 'Typing' })).toHaveFocus();
    expect(screen.getByText('A country is marked on the map. Type its name.')).toBeInTheDocument();
    expect(startLink()).toHaveAttribute('href', '/play/map-click?answer=type');
  });

  it('keeps the height of the longest description, so the rows below stay put (ADR 0040)', () => {
    renderApp('/games/map-click');
    const kept = [...document.querySelectorAll('.start-description [data-text]')];
    expect(kept.map((span) => span.getAttribute('data-text'))).toContain(
      'A country is marked on the map. Type its name.',
    );
    expect(kept.every((span) => span.getAttribute('aria-hidden') === 'true')).toBe(true);
  });

  it('asks about countries only by default; territories are one chip away (ADR 0027)', async () => {
    // Gammaland: a territory in Europe, next to the fixture's Alphaland.
    const gammaland = { ...fixtureCountries[0], id: 'GGG', name: 'Gammaland', isCountry: false };
    const user = userEvent.setup();
    renderApp('/games/map-click?region=europe', {
      loaders: { countries: () => Promise.resolve([...fixtureCountries, gammaland]) },
    });

    expect(await screen.findByRole('radio', { name: '1 country' })).toBeChecked();
    expect(screen.getByText('Territories not asked: Gammaland.')).toBeInTheDocument();
    const noBoard = /on no leaderboard/;
    expect(screen.queryByText(noBoard)).not.toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'All 2, with territories' }));
    expect(screen.getByRole('radio', { name: 'All 2, with territories' })).toHaveFocus();
    expect(screen.getByText('Territories asked too: Gammaland.')).toBeInTheDocument();
    // ADR 0046: said before the round.
    expect(
      screen.getByText('These rounds count for your own bests, but are on no leaderboard.'),
    ).toBeInTheDocument();
    expect(startLink()).toHaveAttribute('href', '/play/map-click?region=europe&territories=on');
    // Kept on the way back to the atlas, for the next game.
    expect(screen.getByRole('link', { name: 'Back to the atlas' })).toHaveAttribute(
      'href',
      '/?region=europe&territories=on',
    );
  });

  it('offers speedrun, as the setting of this browser and not in the URL (ADR 0037)', async () => {
    const user = userEvent.setup();
    renderApp('/games/flag-pick');
    const group = within(screen.getByRole('group', { name: 'After a right answer' }));
    expect(group.getByRole('radio', { name: 'Wait for Next' })).toBeChecked();
    await user.click(group.getByRole('radio', { name: 'Go on by itself' }));
    expect(group.getByRole('radio', { name: 'Go on by itself' })).toBeChecked();
    expect(localStorage.getItem('geoquiz.speedrun')).toBe('on');
    expect(startLink()).toHaveAttribute('href', '/play/flag-pick');

    await user.click(screen.getByRole('link', { name: 'Settings' }));
    const speedrun = within(screen.getByRole('group', { name: 'Speedrun' }));
    expect(speedrun.getByRole('radio', { name: 'On' })).toBeChecked();
  });

  it('says so when a region has no territories', async () => {
    renderApp('/games/map-click?region=africa');
    expect(await screen.findByText('No territories here.')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: '1 country' })).toBeChecked();
  });

  it('changes the region in place, keeping the other settings (ADR 0051)', async () => {
    const user = userEvent.setup();
    renderApp('/games/capital?region=asia&answer=type');
    expect(screen.getByRole('radio', { name: 'Asia' })).toBeChecked();
    expect(startLink()).toHaveAttribute('href', '/play/capital?region=asia&answer=type');
    await user.click(screen.getByRole('radio', { name: 'Europe' }));
    expect(screen.getByRole('radio', { name: 'Europe' })).toHaveFocus();
    expect(startLink()).toHaveAttribute('href', '/play/capital?region=europe&answer=type');
    await user.click(screen.getByRole('radio', { name: 'Whole world' }));
    expect(startLink()).toHaveAttribute('href', '/play/capital?answer=type');
  });

  it('counts a region’s countries, and its territories when they are asked', async () => {
    const { unmount } = renderApp('/games/map-click');
    await vi.waitFor(() =>
      expect(screen.getByRole('radio', { name: 'Africa' })).toHaveAccessibleDescription(
        '1 country',
      ),
    );
    unmount();
    renderApp('/games/map-click?territories=on');
    await vi.waitFor(() =>
      expect(screen.getByRole('radio', { name: 'Africa' })).toHaveAccessibleDescription(
        '1 with territories',
      ),
    );
  });

  it('counts only what the game can ask, like the Countries row', async () => {
    // Never in a flag game: a flag shared with France (data/flags.ts).
    const shared = { ...fixtureCountries[1], id: 'BLM', name: 'Sameflag' };
    renderApp('/games/flag-name', {
      loaders: { countries: () => Promise.resolve([...fixtureCountries, shared]) },
    });
    await vi.waitFor(() =>
      expect(screen.getByRole('radio', { name: 'Africa' })).toHaveAccessibleDescription(
        '1 country',
      ),
    );
  });

  it("switches between a tile's two questions, keeping the answer method where it is offered", async () => {
    const user = userEvent.setup();
    renderApp('/games/capital?region=africa&answer=type');
    await user.click(screen.getByRole('radio', { name: 'Whose capital?' }));
    expect(screen.getByRole('radio', { name: 'Whose capital?' })).toHaveFocus();
    expect(screen.getByRole('heading', { level: 1, name: 'Capitals' })).toBeInTheDocument();
    expect(startLink()).toHaveAttribute('href', '/play/capital-country?region=africa&answer=type');
  });

  it('says "Pick the flag" can only be picked, and drops typing when switching to it', async () => {
    const user = userEvent.setup();
    renderApp('/games/flag-name?answer=type');
    await user.click(screen.getByRole('radio', { name: 'Pick the flag' }));
    expect(screen.queryByRole('group', { name: 'Answer by' })).not.toBeInTheDocument();
    expect(
      screen.getByText('Picking from four, the only way for this question'),
    ).toBeInTheDocument();
    expect(startLink()).toHaveAttribute('href', '/play/flag-pick');
  });

  it('keeps several regions from a link', () => {
    renderApp('/games/map-click?region=africa&region=asia');
    expect(screen.getByText('Africa, Asia')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Africa' })).not.toBeChecked();
    expect(startLink()).toHaveAttribute('href', '/play/map-click?region=africa&region=asia');
  });

  it('shows a sample question for the flag games, which cannot be answered', async () => {
    const { container } = renderApp('/games/flag-pick?region=europe');
    await screen.findByText('A question will look like this');
    const specimen = container.querySelector('.specimen');
    expect(specimen).toHaveAttribute('aria-hidden', 'true');
    expect(specimen).toHaveAttribute('inert');
    // The only European country in the fixture is asked.
    expect(within(specimen as HTMLElement).getByText(/Alphaland/)).toBeInTheDocument();
  });

  it('leaves the sample question out on a phone, so the start button comes up', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('max-width'),
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    try {
      const { container } = renderApp('/games/flag-pick');
      await act(async () => {});
      expect(container.querySelector('.specimen')).not.toBeInTheDocument();
      expect(startLink()).toBeInTheDocument();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('names no territories on the start page of Outlines', async () => {
    const gammaland = { ...fixtureCountries[0], id: 'GGG', name: 'Gammaland', isCountry: false };
    renderApp('/games/outline-name?region=europe', {
      loaders: { countries: () => Promise.resolve([...fixtureCountries, gammaland]) },
    });
    expect(await screen.findByRole('radio', { name: '1 country' })).toBeChecked();
    expect(screen.queryByText(/Territories not asked/)).not.toBeInTheDocument();
  });

  it('shows no best when logged out', async () => {
    renderApp('/games/map-click');
    await act(async () => {});
    expect(screen.queryByText(/your best/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/no round played/i)).not.toBeInTheDocument();
  });

  it('shows the best for exactly these settings when logged in', async () => {
    const user = userEvent.setup();
    const bests = [
      best({ modeId: 'map-click', method: 'click', regions: ['Europe'] }),
      best({ modeId: 'map-click', method: 'type', regions: [] }),
    ];
    renderApp('/games/map-click?region=europe', {
      auth: loggedIn,
      rounds: { bests: () => Promise.resolve(bests) },
    });
    expect(await screen.findByText('8 of 10 in 0:41.2')).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Typing' }));
    expect(screen.getByText('No round played with these settings yet.')).toBeInTheDocument();
  });

  it("shows the world's best for the whole world", async () => {
    const bests = [best({ modeId: 'map-click', method: 'type', regions: [] })];
    renderApp('/games/map-click?answer=type', {
      auth: loggedIn,
      rounds: { bests: () => Promise.resolve(bests) },
    });
    expect(screen.getByRole('radio', { name: 'Whole world' })).toBeChecked();
    expect(await screen.findByText('8 of 10 in 0:41.2')).toBeInTheDocument();
  });

  it('is "off the map" for a game that does not exist', () => {
    renderApp('/games/nope');
    expect(screen.getByRole('heading', { name: 'Off the map' })).toBeInTheDocument();
    expect(screen.getByText(/There is no game called/)).toBeInTheDocument();
  });

  it('starts the round with the chosen settings', async () => {
    const user = userEvent.setup();
    renderApp('/games/map-click?region=europe');
    await user.click(startLink());
    expect(await screen.findByRole('application', { name: 'World map' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Find the country · Europe',
    );
  });
});
