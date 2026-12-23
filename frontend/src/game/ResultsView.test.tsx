import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { AuthProvider } from '../auth/AuthProvider';
import type { RoundsApi, SettingsBest } from '../data/rounds';
import { RoundsApiContext } from '../data/roundsContext';
import { fakeAuthApi, fakeRoundsApi, fixtureGameData } from '../test/fixtures';
import { defaultRoundConfig, type RoundResult } from './engine/types';
import { capitalMode } from './modes/capital/mode';
import { mapClickMode } from './modes/map-click/mode';
import type { GameMode } from './modes/types';
import ResultsView from './ResultsView';

// Alphaland asked and found; Betaland asked, Alphaland clicked. 41.3 s in all.
const result: RoundResult = {
  config: { ...defaultRoundConfig('map-click', 'click'), regions: ['Europe'] },
  answers: [
    { question: { targetId: 'AAA' }, answer: 'AAA', correct: true, askedAt: 0, answeredAt: 10_000 },
    {
      question: { targetId: 'BBB' },
      answer: 'AAA',
      correct: false,
      askedAt: 12_000,
      answeredAt: 43_300,
    },
  ],
  score: 1,
  total: 2,
  startedAt: 0,
  finishedAt: 45_000,
  // The time the answers showed doesn't count (ADR 0026).
  durationMs: 41_300,
};

const previousBest = (score: number, ms: number): SettingsBest => ({
  modeId: 'map-click',
  method: 'click',
  regions: ['Europe'],
  territories: false,
  played: 4,
  perfect: 0,
  best: {
    id: 'earlier',
    modeId: 'map-click',
    method: 'click',
    regions: ['Europe'],
    territories: false,
    score,
    total: 2,
    startedAt: 0,
    finishedAt: ms,
    durationMs: ms,
    savedAt: 1,
  },
});

interface Options {
  loggedIn?: boolean;
  bests?: SettingsBest[] | null;
  rounds?: Partial<RoundsApi>;
  mode?: GameMode;
  round?: RoundResult;
}

function renderResults({ loggedIn = false, bests = null, rounds, mode, round }: Options = {}) {
  const session = () => Promise.resolve(loggedIn ? { username: 'Ann' } : null);
  return render(
    <AuthProvider api={{ ...fakeAuthApi(), getSession: session }}>
      <RoundsApiContext value={{ ...fakeRoundsApi(), ...rounds }}>
        <MemoryRouter>
          <ResultsView
            roundId="this-round"
            result={round ?? result}
            mode={mode ?? mapClickMode}
            data={fixtureGameData}
            bests={bests}
            bestsSettled
            onPlayAgain={() => {}}
          />
        </MemoryRouter>
      </RoundsApiContext>
    </AuthProvider>,
  );
}

describe('ResultsView', () => {
  it('opens at the top, with "Play again" at its end focused', () => {
    document.documentElement.scrollTop = 500;
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    renderResults();
    expect(document.documentElement.scrollTop).toBe(0);
    expect(screen.getByRole('button', { name: 'Play again' })).toHaveFocus();
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    focus.mockRestore();
  });

  it('has the score and the time as its title, and the settings under them', async () => {
    renderResults();
    await act(async () => {});
    expect(
      screen.getByRole('heading', { name: 'Round complete: 1 of 2 right in 0:41.3' }),
    ).toBeInTheDocument();
    expect(document.title).toBe('1 of 2 · Find the country · Europe — Paper Globe');
    expect(screen.getByText(/, Europe, by/)).toHaveTextContent(
      'Find the country, Europe, by clicking the map',
    );
    expect(screen.getByRole('button', { name: 'Play again' })).toHaveFocus();
    expect(screen.getByRole('link', { name: 'Back to the atlas' })).toHaveAttribute(
      'href',
      '/?region=europe',
    );
  });

  it('logs every question, with a wrong answer struck through', async () => {
    renderResults();
    await act(async () => {});
    const rows = within(screen.getByRole('list', { name: 'Every question' })).getAllByRole(
      'listitem',
    );
    expect(rows.map((row) => row.textContent)).toEqual([
      '1Alphaland✓, right',
      '2BetalandYou clicked Alphaland✗, wrong',
    ]);
    expect(rows[1].querySelector('s')).toHaveTextContent('Alphaland');
  });

  it('says what was typed, as typed', async () => {
    renderResults({
      mode: capitalMode,
      round: {
        ...result,
        config: { ...defaultRoundConfig('capital', 'type'), regions: ['Europe'] },
        answers: [
          {
            question: { targetId: 'AAA' },
            answer: '',
            typed: 'Atlantis',
            correct: false,
            askedAt: 0,
            answeredAt: 1000,
          },
        ],
      },
    });
    await act(async () => {});
    expect(screen.getByText(/You typed/)).toHaveTextContent('You typed “Atlantis”');
  });

  it('says what the round changed on the player’s globe (ADR 0057)', async () => {
    const save: RoundsApi['save'] = async (id, round) => ({
      ...(await fakeRoundsApi().save(id, round)),
      globe: { discovered: ['AAA'], spotted: [], faded: ['BBB'] },
    });
    renderResults({ loggedIn: true, rounds: { save } });
    const note = await screen.findByRole('region', { name: 'On your globe' });
    expect(within(note).getAllByRole('listitem')).toHaveLength(2);
    expect(note).toHaveTextContent('1 newly discovered Alphaland');
    expect(note).toHaveTextContent('1 faded back Betaland');
    expect(screen.getByRole('button', { name: 'Play again' })).toHaveFocus();
  });

  it('says nothing about the globe when the round changed nothing', async () => {
    const save: RoundsApi['save'] = async (id, round) => ({
      ...(await fakeRoundsApi().save(id, round)),
      globe: { discovered: [], spotted: [], faded: [] },
    });
    renderResults({ loggedIn: true, rounds: { save } });
    await screen.findByText(/Saved to/);
    expect(screen.queryByText('On your globe')).not.toBeInTheDocument();
  });

  describe('with a map drawn', () => {
    // jsdom lays nothing out: give every element a size, so the map is drawn.
    beforeEach(() => {
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
        DOMRect.fromRect({ width: 400, height: 300 }),
      );
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('picks out a row’s country on the map, and the other way round', async () => {
      const user = userEvent.setup();
      renderResults();
      await act(async () => {});
      const rows = within(screen.getByRole('list', { name: 'Every question' })).getAllByRole(
        'listitem',
      );
      const asked = document.querySelectorAll('.round-map-asked');
      expect([...asked].map((path) => path.getAttribute('class'))).toEqual([
        'round-map-asked round-map-asked--right',
        'round-map-asked round-map-asked--wrong',
      ]);
      expect(document.querySelectorAll('.round-map-number')).toHaveLength(2);

      // The picked-out country's outline is drawn again on top.
      const outline = () => document.querySelector('.round-map-active path')?.getAttribute('d');
      await user.hover(rows[1]);
      expect(outline()).toBe(asked[1].getAttribute('d'));
      expect(rows[1]).toHaveClass('results-row--on');
      await user.unhover(rows[1]);
      expect(outline()).toBeUndefined();

      await user.hover(asked[0]);
      expect(rows[0]).toHaveClass('results-row--on');
      await user.unhover(asked[0]);

      // Tabbing to a row does the same.
      act(() => rows[0].focus());
      expect(outline()).toBe(asked[0].getAttribute('d'));
    });

    it('keeps a clicked question picked out, from the log or the map', async () => {
      const user = userEvent.setup();
      renderResults();
      await act(async () => {});
      const rows = within(screen.getByRole('list', { name: 'Every question' })).getAllByRole(
        'listitem',
      );
      const picked = () => rows.map((row) => row.classList.contains('results-row--on'));

      await user.click(rows[1]);
      await user.unhover(rows[1]);
      expect(picked()).toEqual([false, true]);
      expect(rows[1]).toHaveAttribute('aria-current', 'true');
      expect(document.querySelector('.round-map-number--on')).toHaveTextContent('2');

      // Pointing at another one shows that one meanwhile.
      await user.hover(rows[0]);
      expect(picked()).toEqual([true, false]);
      await user.unhover(rows[0]);
      expect(picked()).toEqual([false, true]);

      // A number on the map: a click beside it, as a finger would, still means it.
      const svg = document.querySelector('.round-map-svg')!;
      const first = document.querySelector('.round-map-number')!;
      const [x, y] = /translate\((.+), (.+)\)/
        .exec(first.getAttribute('transform')!)!
        .slice(1)
        .map(Number);
      const scrollIntoView = vi.fn();
      rows[0].scrollIntoView = scrollIntoView;
      fireEvent.click(svg, { clientX: x - 15, clientY: y });
      expect(picked()).toEqual([true, false]);
      expect(scrollIntoView).toHaveBeenCalled();

      // Clicked again, or on nothing: none.
      fireEvent.click(svg, { clientX: x, clientY: y });
      expect(picked()).toEqual([false, false]);
      await user.click(rows[0]);
      await user.unhover(rows[0]);
      fireEvent.click(svg, { clientX: x + 5000, clientY: y });
      expect(picked()).toEqual([false, false]);
    });

    it('selects the focused row with Enter, so it stays after tabbing on', async () => {
      const user = userEvent.setup();
      renderResults();
      await act(async () => {});
      const row = within(screen.getByRole('list', { name: 'Every question' })).getAllByRole(
        'listitem',
      )[0];
      act(() => row.focus());
      await user.keyboard('{Enter}');
      act(() => row.blur());
      expect(row).toHaveClass('results-row--on');

      // A right-click on the focused row must not cost it its next keyboard focus.
      act(() => row.focus());
      await user.keyboard('{Enter}');
      fireEvent.mouseDown(row, { button: 2 });
      act(() => row.blur());
      expect(row).not.toHaveClass('results-row--on');
      act(() => row.focus());
      expect(row).toHaveClass('results-row--on');
    });
  });

  it('says where a saved round put the player on its board', async () => {
    renderResults({
      loggedIn: true,
      rounds: {
        save: (roundId) =>
          fakeRoundsApi()
            .save(roundId, result)
            .then(({ round }) => ({
              round,
              place: { region: 'Europe', rank: 4, players: 12, thisRound: true },
              globe: null,
            })),
      },
    });
    expect(await screen.findByText(/^Saved to/)).toHaveTextContent(
      'Saved to your scores. That puts you 4th on the Europe leaderboard.',
    );
  });

  it('says "New best" once a round that beats the best is saved', async () => {
    renderResults({ loggedIn: true, bests: [previousBest(0, 20_000)] });
    await screen.findByText(/^Saved to/);
    expect(screen.getByText('New best').parentElement).toHaveTextContent(
      'New best Your best was 0 of 2',
    );
  });

  it('says "New best time" for the same score, faster', async () => {
    renderResults({ loggedIn: true, bests: [previousBest(1, 43_700)] });
    await screen.findByText(/^Saved to/);
    expect(screen.getByText('New best time').parentElement).toHaveTextContent(
      'New best time 2.4 s faster than 0:43.7',
    );
  });

  it('says nothing of a best the round did not beat, or before it is saved', async () => {
    renderResults({ loggedIn: true, bests: [previousBest(1, 40_000)] });
    await screen.findByText(/^Saved to/);
    expect(screen.queryByText(/New best/)).not.toBeInTheDocument();

    // Logged out: never saved, so never a best on record.
    renderResults({ bests: [previousBest(0, 20_000)] });
    await act(async () => {});
    expect(screen.queryByText(/New best/)).not.toBeInTheDocument();
  });
});
