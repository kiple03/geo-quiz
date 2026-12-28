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
    expect(screen.getByRole('link', { name: /^Your discoveries: 1 countries/ })).toHaveAttribute(
      'href',
      '/me',
    );
    await user.click(screen.getByRole('radio', { name: 'Whole world' }));
    expect(counts()).toHaveTextContent('1 countries 0 capitals 0 flags discovered of 2');
  });

  it('leads to log in when logged out, and still to the globe if the counts can’t be had', async () => {
    const mine = vi.fn(() => Promise.reject(new Error('boom')));
    const { unmount } = renderApp('/', { progress: { mine } });
    expect(await screen.findByRole('link', { name: 'Start your globe' })).toHaveAttribute(
      'href',
      '/login',
    );
    expect(mine).not.toHaveBeenCalled();
    unmount();
    renderApp('/', {
      auth: { getSession: () => Promise.resolve({ username: 'Ann' }) },
      progress: { mine },
    });
    expect(await screen.findByRole('link', { name: 'Your discoveries' })).toHaveAttribute(
      'href',
      '/me',
    );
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

  it('rests between two drawings of the spin, and while out of sight', async () => {
    let see: (seen: boolean) => void = () => {};
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(tell: (entries: { isIntersecting: boolean }[]) => void) {
          see = (seen) => tell([{ isIntersecting: seen }]);
        }
        observe() {}
        disconnect() {}
      },
    );
    const frames = new Map<number, FrameRequestCallback>();
    let id = 0;
    vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) => {
      frames.set(++id, frame);
      return id;
    });
    vi.stubGlobal('cancelAnimationFrame', (frame: number) => frames.delete(frame));
    const runFrames = (at: number) => {
      const waiting = [...frames.values()];
      frames.clear();
      for (const frame of waiting) frame(at);
    };
    const land = () => document.querySelector('.book-globe [data-part="tinted"]')?.outerHTML;
    saveMotionChoice('on');
    try {
      render(
        <GameDataProvider loaders={fixtureLoaders}>
          <BookGlobe regions={[]} territories={false} name="Whole world" />
        </GameDataProvider>,
      );
      await vi.waitFor(() => expect(frames.size).toBe(1));
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      const start = performance.now() + 10_000;
      runFrames(start);
      const first = land();
      // Nothing is asked of the browser until it is time for the next drawing.
      expect(frames.size).toBe(0);
      vi.advanceTimersByTime(100);
      expect(frames.size).toBe(1);
      runFrames(start + 1_000);
      const second = land();
      expect(second).not.toBe(first);

      see(false);
      vi.advanceTimersByTime(1_000);
      expect(frames.size).toBe(0);

      // Back in sight it goes on from where it was, however long that took.
      see(true);
      expect(frames.size).toBe(1);
      runFrames(start + 20_000);
      expect(land()).toBe(second);
    } finally {
      vi.useRealTimers();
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

  it('has no way to a globe when the API can’t be reached', async () => {
    const down = new ApiError('Down', { status: 0, reachedApi: false });
    renderApp('/', { auth: { getSession: () => Promise.reject(down) } });
    await act(async () => {});
    expect(document.querySelector('.book-counts')).toBeNull();
  });
});
