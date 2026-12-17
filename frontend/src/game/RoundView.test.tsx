import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { MemoryRouter } from 'react-router';
import { AuthProvider } from '../auth/AuthProvider';
import { unreachable } from '../data/api';
import { RoundsApiContext } from '../data/roundsContext';
import { fakeAuthApi, fakeRoundsApi, fixtureGameData } from '../test/fixtures';
import type { RoundConfig, RoundResult } from './engine/types';
import { mapClickMode } from './modes/map-click/mode';
import type { GameMode, PlayProps } from './modes/types';
import RoundView from './RoundView';

const config: RoundConfig = {
  modeId: 'test',
  answerMethod: 'pick',
  questionCount: 2,
  autoAdvanceMs: null,
  regions: [],
  territories: false,
};

/** A mode with local state, like a future "type the answer" mode. */
function TypingPlay({ onAnswer }: PlayProps) {
  const [text, setText] = useState('');
  return (
    <>
      <input aria-label="Answer" value={text} onChange={(e) => setText(e.target.value)} />
      <button type="button" onClick={() => onAnswer(text)}>
        Submit
      </button>
    </>
  );
}

const typingMode: GameMode = { ...mapClickMode, id: 'typing', Play: TypingPlay };

function renderRound(mode: GameMode, roundConfig: RoundConfig) {
  return render(
    // Nobody logged in: the round reads the player's bests from the session.
    <AuthProvider api={fakeAuthApi()}>
      <MemoryRouter>
        <RoundView mode={mode} data={fixtureGameData} config={roundConfig} onPlayAgain={() => {}} />
      </MemoryRouter>
    </AuthProvider>,
  );
}

/** A mode that answers right with one click. */
function RightPlay({ question, onAnswer }: PlayProps) {
  return (
    <button type="button" onClick={() => onAnswer(question.targetId)}>
      Answer right
    </button>
  );
}

const rightMode: GameMode = { ...mapClickMode, id: 'right', Play: RightPlay };

describe('RoundView', () => {
  it('moves on by itself after a right answer only in a round set up to', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      const { unmount } = renderRound(rightMode, config);
      await user.click(screen.getByRole('button', { name: 'Answer right' }));
      await act(() => vi.advanceTimersByTime(5000));
      expect(screen.getByText('Question 1 of 2')).toBeInTheDocument();
      unmount();

      renderRound(rightMode, { ...config, autoAdvanceMs: 1000 });
      await user.click(screen.getByRole('button', { name: 'Answer right' }));
      await act(() => vi.advanceTimersByTime(1000));
      expect(screen.getByText('Question 2 of 2')).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('waits for Next once the player takes hold of the map beside the question (ADR 0038)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
      DOMRect.fromRect({ width: 400, height: 300 }),
    );
    try {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      renderRound({ ...rightMode, inset: 'country' }, { ...config, autoAdvanceMs: 1000 });
      await user.click(screen.getByRole('button', { name: 'Answer right' }));
      await user.click(screen.getByRole('button', { name: 'Zoom in' }));
      await act(() => vi.advanceTimersByTime(5000));
      expect(screen.getByText('Question 1 of 2')).toBeInTheDocument();
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it('shows a message instead of crashing when no questions match', () => {
    renderRound(mapClickMode, { ...config, regions: ['Nowhere'] });
    expect(screen.getByRole('alert')).toHaveTextContent('No questions match these settings');
    expect(screen.getByRole('link', { name: 'Back to the atlas' })).toBeInTheDocument();
  });

  it("gives each question a fresh Play component, so a mode's state resets", async () => {
    const user = userEvent.setup();
    renderRound(typingMode, config);

    await user.type(screen.getByRole('textbox', { name: 'Answer' }), 'Alphaland');
    await user.click(screen.getByRole('button', { name: 'Submit' }));
    await user.click(screen.getByRole('button', { name: 'Next question' }));

    expect(screen.getByText('Question 2 of 2')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Answer' })).toHaveValue('');
  });

  it('keeps the round id when it renders again, so a retried save is the same round', async () => {
    const user = userEvent.setup();
    const fake = fakeRoundsApi();
    let reachable = false;
    const save = vi.fn((id: string, result: RoundResult) =>
      reachable ? fake.save(id, result) : Promise.reject(unreachable(0)),
    );
    // A function: each call is a new element, so `rerender` really renders RoundView again.
    const round = () => (
      <AuthProvider
        api={{ ...fakeAuthApi(), getSession: () => Promise.resolve({ username: 'Ann' }) }}
      >
        <RoundsApiContext value={{ ...fake, save }}>
          <MemoryRouter>
            <RoundView
              mode={typingMode}
              data={fixtureGameData}
              config={{ ...config, questionCount: 1 }}
              onPlayAgain={() => {}}
            />
          </MemoryRouter>
        </RoundsApiContext>
      </AuthProvider>
    );
    const { rerender } = render(round());
    await user.click(screen.getByRole('button', { name: 'Submit' }));
    await user.click(screen.getByRole('button', { name: 'See results' }));
    const retry = await screen.findByRole('button', { name: 'Try again' });

    rerender(round());
    reachable = true;
    await user.click(retry);
    await screen.findByText(/^Saved to/);
    expect(save).toHaveBeenCalledTimes(2);
    expect(save.mock.calls[1][0]).toBe(save.mock.calls[0][0]);
  });
});
