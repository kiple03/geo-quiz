import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '../../data/api';
import { saveMotionChoice } from '../../settings/motion';
import { GameDataProvider } from '../../data/GameDataProvider';
import { fixtureCountries, fixtureLoaders } from '../../test/fixtures';
import { renderApp } from '../../test/renderApp';
import BookGlobe from './BookGlobe';
import { TILE_SAMPLES } from './tileSamples';

const countIn = (region: string) => fixtureCountries.filter((c) => c.region === region).length;
const globeName = () => document.querySelector('.book-globe-name')?.textContent;

describe('RegionBook (ADR 0028)', () => {
  it('opens at the chosen region: its key row checked, with its count, and its name on the globe', async () => {
    renderApp('/?region=europe');
    const europe = screen.getByRole('radio', { name: 'Europe' });
    expect(europe).toBeChecked();
    expect(screen.getByRole('group', { name: 'Pick a region' })).toBeInTheDocument();
    expect(globeName()).toBe('EUROPE');
    await vi.waitFor(() =>
      expect(europe).toHaveAccessibleDescription(`${countIn('Europe')} country`),
    );
  });

  it('opens at the whole world on a plain visit', async () => {
    renderApp('/');
    const world = screen.getByRole('radio', { name: 'Whole world' });
    expect(world).toBeChecked();
    expect(globeName()).toBe('WHOLE WORLD');
    await vi.waitFor(() =>
      expect(world).toHaveAccessibleDescription(`${fixtureCountries.length} countries`),
    );
  });

  it('counts what the player has discovered in the chosen region (ADR 0057)', async () => {
    const user = userEvent.setup();
    renderApp('/?region=europe', {
      auth: { getSession: () => Promise.resolve({ username: 'Ann' }) },
      progress: {
        mine: () =>
          Promise.resolve({
            countries: new Map([['AAA', 'discovered']]),
            capitals: new Map([['AAA', 'spotted']]),
            flags: new Map(),
          }),
      },
    });
    const counts = () => document.querySelector('.book-counts');
    await vi.waitFor(() =>
      expect(counts()).toHaveTextContent('1 countries 0 capitals 0 flags discovered of 1'),
    );
    await user.click(screen.getByRole('radio', { name: 'Whole world' }));
    expect(counts()).toHaveTextContent('1 countries 0 capitals 0 flags discovered of 2');
  });

  it('leaves the counts out for a logged-out player, or if they can’t be had', async () => {
    const mine = vi.fn(() => Promise.reject(new Error('boom')));
    const { unmount } = renderApp('/', { progress: { mine } });
    await screen.findByRole('link', { name: 'Log in' });
    expect(document.querySelector('.book-counts')).toBeNull();
    expect(mine).not.toHaveBeenCalled();
    unmount();
    renderApp('/', {
      auth: { getSession: () => Promise.resolve({ username: 'Ann' }) },
      progress: { mine },
    });
    await vi.waitFor(() => expect(mine).toHaveBeenCalled());
    await vi.waitFor(() => expect(document.querySelector('.book-counts')).toBeNull());
  });

  it('counts territories only when they are asked (ADR 0027)', async () => {
    const gammaland = { ...fixtureCountries[0], id: 'GGG', name: 'Gammaland', isCountry: false };
    renderApp('/?region=europe&territories=on', {
      loaders: { countries: () => Promise.resolve([...fixtureCountries, gammaland]) },
    });
    await vi.waitFor(() =>
      expect(screen.getByRole('radio', { name: 'Europe' })).toHaveAccessibleDescription(
        `${countIn('Europe') + 1} with territories`,
      ),
    );
  });

  it('checks no row for a link with several regions, and names them on the globe', () => {
    renderApp('/?region=africa&region=europe');
    expect(screen.getByRole('radio', { name: 'Whole world' })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: 'Europe' })).not.toBeChecked();
    expect(globeName()).toBe('AFRICA, EUROPE');
  });

  it('turns to the region a key row is picked for', async () => {
    const user = userEvent.setup();
    renderApp('/?region=europe');
    await user.click(screen.getByRole('radio', { name: 'Oceania' }));
    expect(screen.getByRole('radio', { name: 'Oceania' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Oceania' })).toHaveFocus();
    expect(globeName()).toBe('OCEANIA');
  });

  it("shows the region's flags on the Flags tile", async () => {
    const user = userEvent.setup();
    const { container } = renderApp('/?region=europe');
    const flags = () =>
      [...container.querySelectorAll('.tile-flags img')].map((img) =>
        img.getAttribute('src')?.replace(/^.*\/(\w+)\.svg$/, '$1'),
      );
    expect(flags()).toEqual(TILE_SAMPLES.europe.flags);
    await user.click(screen.getByRole('radio', { name: 'Oceania' }));
    expect(flags()).toEqual(TILE_SAMPLES.oceania.flags);
    await act(async () => {});
  });

  it('never draws NaN when a spinning globe is drawn anew just before its start time', async () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) => frames.push(frame));
    const runFrames = (at: number) => {
      for (const frame of frames.splice(0)) frame(at);
    };
    saveMotionChoice('on');
    try {
      const globe = () => (
        <GameDataProvider loaders={fixtureLoaders}>
          <BookGlobe regions={[]} territories={false} name="Whole world" />
        </GameDataProvider>
      );
      const { rerender } = render(globe());
      await vi.waitFor(() => expect(frames.length).toBeGreaterThan(0));
      // Turned away from where it started, then rendered again: no turn to make, and the
      // first frame's time is before the moment the drawing started.
      runFrames(performance.now() + 10_000);
      frames.length = 0;
      rerender(globe());
      expect(frames.length).toBeGreaterThan(0);
      runFrames(performance.now() - 1_000);
      const drawn = [...document.querySelectorAll('.book-globe [data-part]')].map((path) =>
        path.getAttribute('d'),
      );
      expect(drawn.some((d) => d)).toBe(true);
      expect(drawn.join('')).not.toContain('NaN');
    } finally {
      saveMotionChoice('device');
      vi.unstubAllGlobals();
    }
  });

  it('has a way down to the games on the title card (ADR 0040)', async () => {
    const user = userEvent.setup();
    renderApp('/');
    await user.click(screen.getByRole('button', { name: 'Choose a game' }));
    expect(screen.getByRole('group', { name: 'Games' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('link', { name: /Find the country/ })).toHaveFocus();
  });

  it('has a ribbon to the player’s globe, or to log in for one (ADR 0058)', async () => {
    const { unmount } = renderApp('/', {
      auth: { getSession: () => Promise.resolve({ username: 'Ann' }) },
    });
    expect(await screen.findByRole('link', { name: 'See your globe' })).toHaveAttribute(
      'href',
      '/me',
    );
    unmount();
    renderApp('/');
    expect(await screen.findByRole('link', { name: 'Log in to start your globe' })).toHaveAttribute(
      'href',
      '/login',
    );
  });

  it('has no ribbon when the API can’t be reached', async () => {
    const down = new ApiError('Down', { status: 0, reachedApi: false });
    renderApp('/', { auth: { getSession: () => Promise.reject(down) } });
    await act(async () => {});
    expect(document.querySelector('.book-ribbon')).toBeNull();
  });
});
