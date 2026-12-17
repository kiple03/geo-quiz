import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Country } from '../../../data/types';
import type { RoundResult } from '../../engine/types';
import { fakeRoundsApi, fixtureCountries, fixtureLoaders } from '../../../test/fixtures';
import { renderApp } from '../../../test/renderApp';

// Four countries with capitals, so every question has four options; two in Europe and
// two in Africa for the region test. Kingston twice, like Jamaica and Norfolk Island.
const base = fixtureCountries[0];
const countries: Country[] = [
  { ...base, id: 'AAA', name: 'Alphaland', region: 'Europe', capitals: ['Alpha City'] },
  { ...base, id: 'BBB', name: 'Betaland', region: 'Africa', capitals: ['Kingston'] },
  { ...base, id: 'CCC', name: 'Gammaland', region: 'Europe', capitals: ['Gamma Town'] },
  { ...base, id: 'DDD', name: 'Deltaland', region: 'Africa', capitals: ['Delta Port'] },
  { ...base, id: 'EEE', name: 'Epsilonia', region: 'Africa', capitals: ['Kingston'] },
  { ...base, id: 'NOC', name: 'No Capital Land', region: 'Africa', capitals: [] },
];
const capitalOf = new Map(countries.map((c) => [c.name, c.capitals[0]]));

const askedCountry = () => {
  const name = screen.getByText(/^Name the capital of/).querySelector('strong')?.textContent;
  if (!name) throw new Error('no prompt');
  return name;
};
const option = (name: string | RegExp) => screen.getByRole('button', { name });
/** The capitals offered for the current question, in order. */
const optionLabels = () =>
  [...screen.getByRole('group', { name: /^Capital of/ }).querySelectorAll('.choice-label')].map(
    (el) => el.textContent ?? '',
  );

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(() => {
  vi.useRealTimers();
});

async function startGame(path = '/play/capital') {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  const world = vi.fn(fixtureLoaders.world);
  renderApp(path, { loaders: { countries: () => Promise.resolve(countries), world } });
  const group = await screen.findByRole('group', { name: /^Capital of/ });
  // Focus is moved by an effect that can run after the options appear.
  await waitFor(() => expect(group.querySelector('button')).toHaveFocus());
  return { user, world };
}

describe('Capital game', () => {
  it('plays a round, loading the world map once for the inset', async () => {
    const { user, world } = await startGame();
    expect(screen.getByText('Question 1 of 5')).toBeInTheDocument();
    expect(screen.queryByRole('application')).not.toBeInTheDocument();
    expect(screen.queryByText(/No Capital Land/)).not.toBeInTheDocument();

    for (let i = 0; i < 5; i++) {
      await user.click(option(capitalOf.get(askedCountry())!));
      expect(screen.getByRole('status')).toHaveTextContent(/^Correct!/);
      await user.keyboard('{Enter}'); // "Next" has focus after every answer
    }
    expect(
      screen.getByRole('heading', { name: /^Round complete: 5 of 5 right in / }),
    ).toBeInTheDocument();
    // Every round shows the inset map, then the map of the round (ADR 0025).
    expect(world).toHaveBeenCalledTimes(1);
  });

  it('never offers the same capital twice', async () => {
    await startGame();
    const labels = optionLabels();
    expect(labels).toHaveLength(4);
    expect(new Set(labels).size).toBe(4);
  });

  it('explains a wrong answer and waits for "Next"', async () => {
    const { user } = await startGame();
    const asked = askedCountry();
    const right = capitalOf.get(asked)!;
    expect(screen.getByRole('group', { name: `Capital of ${asked}` })).toBeInTheDocument();
    const wrong = optionLabels().find((label) => label !== right)!;

    await user.click(option(wrong));
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent(/^Not quite: .+ is the capital of .+\./);
    expect(status).toHaveTextContent(`The capital of ${asked} is ${right}.`);
    expect(option(`${wrong}, your answer`)).toBeInTheDocument();
    expect(option(`${right}, right answer`)).toBeInTheDocument();

    await act(() => vi.advanceTimersByTime(5000));
    expect(screen.getByText('Question 1 of 5')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next question' })).toHaveFocus();
  });

  it('can be played with the number keys, with focus back on the options each question', async () => {
    const { user } = await startGame();
    const answerByKey = () =>
      user.keyboard(String(optionLabels().indexOf(capitalOf.get(askedCountry())!) + 1));

    await answerByKey();
    expect(screen.getByRole('status')).toHaveTextContent(/^Correct!/);
    // Enter on "Next" removes it; focus goes back to the options.
    await user.keyboard('{Enter}'); // "Next" has focus after every answer
    expect(screen.getByText('Question 2 of 5')).toBeInTheDocument();
    const group = screen.getByRole('group', { name: /^Capital of/ });
    expect(group.querySelector('button')).toHaveFocus();

    await answerByKey();
    expect(screen.getByRole('status')).toHaveTextContent(/^Correct!/);
  });

  it('keeps the feedback when Enter is held down on an option', async () => {
    const { user } = await startGame();
    await user.keyboard('{Enter>4/}');
    expect(screen.getByRole('status')).not.toHaveTextContent('');
    expect(screen.getByText('Question 1 of 5')).toBeInTheDocument();
  });

  it('asks only about the chosen region', async () => {
    await startGame('/play/capital?region=europe');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Name the capital · Europe',
    );
    expect(screen.getByText('Question 1 of 2')).toBeInTheDocument();
    expect(['Alphaland', 'Gammaland']).toContain(askedCountry());
  });
});

describe('Capital game without the world map', () => {
  it('plays on with no inset or results map when only the map fails to load', async () => {
    renderApp('/play/capital', {
      loaders: {
        countries: () => Promise.resolve(countries),
        world: () => Promise.reject(new Error('offline')),
      },
    });
    expect(await screen.findByRole('group', { name: /^Capital of/ })).toBeInTheDocument();
    expect(document.querySelector('.inset-map')).toBeNull();
    expect(screen.queryByText(/could not load/i)).not.toBeInTheDocument();
  });
});

describe('Capital game, answered by typing (ADRs 0022, 0023)', () => {
  async function startTyping() {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const fake = fakeRoundsApi();
    const save = vi.fn((id: string, result: RoundResult) => fake.save(id, result));
    renderApp('/play/capital?answer=type', {
      loaders: { countries: () => Promise.resolve(countries), world: fixtureLoaders.world },
      auth: { getSession: () => Promise.resolve({ username: 'Ann' }) },
      rounds: { save },
    });
    const field = await screen.findByRole('textbox', { name: /^Capital of/ });
    await waitFor(() => expect(field).toHaveFocus());
    return { user, save };
  }
  const field = () => screen.getByRole('textbox', { name: /^Capital of/ });

  it('plays a round by typing, and saves it with the method and the text', async () => {
    const { user, save } = await startTyping();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Name the capital · typing',
    );
    expect(screen.queryByRole('group', { name: /^Capital of/ })).not.toBeInTheDocument();

    // Question 1: misspelt.
    const first = askedCountry();
    await user.type(field(), 'Atlantis{Enter}');
    expect(screen.getByRole('status')).toHaveTextContent(
      `Not quite: the capital of ${first} is ${capitalOf.get(first)}.`,
    );
    expect(document.querySelector('.typed-answer-fix')).toHaveTextContent(
      `✓ ${capitalOf.get(first)}`,
    );
    await user.click(screen.getByRole('button', { name: 'Next question' }));

    // The rest right, in lower case with extra spaces; focus is back in the field.
    for (let i = 1; i < 5; i++) {
      await waitFor(() => expect(field()).toHaveFocus());
      await user.type(field(), `  ${capitalOf.get(askedCountry())!.toLowerCase()} {Enter}`);
      expect(screen.getByRole('status')).toHaveTextContent(/^Correct!/);
      await user.keyboard('{Enter}'); // "Next" has focus after every answer
    }

    expect(
      screen.getByRole('heading', { name: /^Round complete: 4 of 5 right in / }),
    ).toBeInTheDocument();
    expect(screen.getByText(/You typed/)).toHaveTextContent('You typed “Atlantis”');
    await screen.findByText(/^Saved to/);
    const [, result] = save.mock.calls[0];
    expect(result.config.answerMethod).toBe('type');
    expect(result.answers[0]).toMatchObject({ answer: '', typed: 'Atlantis', correct: false });
    expect(result.answers[1]).toMatchObject({ correct: true });
    expect(result.answers[1].answer).toBe(result.answers[1].question.targetId);
    // Its board is the typing one.
    expect(
      within(screen.getByRole('main')).getByRole('link', { name: 'Leaderboard' }),
    ).toHaveAttribute('href', '/leaderboard/capital?answer=type');
  });

  it("explains another country's capital", async () => {
    const { user } = await startTyping();
    const asked = askedCountry();
    // Kingston is Betaland's and Epsilonia's: unless one of them is asked, it is wrong.
    const other = asked === 'Alphaland' ? 'Gamma Town' : 'Alpha City';
    const owner = other === 'Gamma Town' ? 'Gammaland' : 'Alphaland';
    await user.type(field(), `${other}{Enter}`);
    expect(screen.getByRole('status')).toHaveTextContent(
      `Not quite: ${other} is the capital of ${owner}.`,
    );
    expect(field()).toHaveValue(other);
  });

  it('says which answer counted when it is not the capital shown, and marks it (ADR 0039)', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const several: Country = {
      ...base,
      name: 'Alphaland',
      capitals: ['Alpha City', 'Second City'],
      capitalPositions: [
        [5, 5],
        [6, 6],
      ],
      capitalNames: { 'Alpha City': ['Old Alpha'] },
      otherCities: ['Big Port'],
    };
    const answer = async (text: string) => {
      const { unmount } = renderApp('/play/capital?answer=type', {
        loaders: { countries: () => Promise.resolve([several]), world: fixtureLoaders.world },
      });
      await user.type(await screen.findByRole('textbox', { name: /^Capital of/ }), text);
      await user.keyboard('{Enter}');
      const message = screen.getByRole('status').textContent;
      const caption = screen.getByText(/, capital of Alphaland$/).textContent;
      unmount();
      sessionStorage.clear();
      return [message, caption];
    };
    const right = 'Correct! The capital of Alphaland is Alpha City (also Second City).';
    expect(await answer('old alpha')).toEqual([right, 'Alpha City, capital of Alphaland']);
    expect(await answer('second city')).toEqual([right, 'Second City, capital of Alphaland']);
    expect(await answer('big port')).toEqual([
      `${right} Big Port counts too.`,
      'Alpha City, capital of Alphaland',
    ]);
  });

  it('names the typed city when it only counts for another country', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const two = countries
      .filter((c) => c.region === 'Europe')
      .map((c) => ({ ...c, otherCities: [`Port of ${c.name}`] }));
    renderApp('/play/capital?answer=type', {
      loaders: { countries: () => Promise.resolve(two), world: fixtureLoaders.world },
    });
    await screen.findByRole('textbox', { name: /^Capital of/ });
    const other = askedCountry() === 'Alphaland' ? 'Gammaland' : 'Alphaland';
    await user.type(field(), `port of ${other}{Enter}`);
    expect(screen.getByRole('status')).toHaveTextContent(
      `Not quite: Port of ${other} counts for ${other}. The capital of`,
    );
  });
});
