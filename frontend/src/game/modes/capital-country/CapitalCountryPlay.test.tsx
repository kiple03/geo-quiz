import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createGameData } from '../../../data/load';
import type { Country } from '../../../data/types';
import { fixtureCountries, fixtureLoaders } from '../../../test/fixtures';
import { renderApp } from '../../../test/renderApp';
import { defaultRoundConfig } from '../../engine/types';
import CapitalCountryPlay from './CapitalCountryPlay';
import { capitalCountryMode } from './mode';

// Two shared Kingstons (like Jamaica and Norfolk Island), one country with three
// capitals (like South Africa), and one without a capital that is never asked.
const base = fixtureCountries[0];
const countries: Country[] = [
  { ...base, id: 'AAA', name: 'Alphaland', region: 'Europe', capitals: ['Alpha City'] },
  { ...base, id: 'BBB', name: 'Betaland', region: 'Africa', capitals: ['Kingston'] },
  { ...base, id: 'CCC', name: 'Gammaland', region: 'Europe', capitals: ['Gamma Town'] },
  {
    ...base,
    id: 'DDD',
    name: 'Deltaland',
    region: 'Africa',
    capitals: ['Delta Port', 'Delta Hill', 'Delta Bay'],
  },
  { ...base, id: 'EEE', name: 'Epsilonia', region: 'Africa', capitals: ['Kingston'] },
  { ...base, id: 'FFF', name: 'Zetaland', region: 'Africa', capitals: ['Zeta'] },
  { ...base, id: 'NOC', name: 'No Capital Land', region: 'Africa', capitals: [] },
];

/** The asked capital, from the prompt. */
const askedCapital = () => {
  const capital = screen.getByText(/^Which country has the capital/).querySelector('strong');
  if (!capital?.textContent) throw new Error('no prompt');
  return capital.textContent.replace(/\?$/, '');
};
/** The country names offered for the current question, in order. */
const optionLabels = () =>
  [
    ...screen
      .getByRole('group', { name: /^Country with the capital/ })
      .querySelectorAll('.choice-label'),
  ].map((el) => el.textContent ?? '');
/** The right option among those shown: the one country with the asked capital. */
const rightAnswer = () => {
  const capital = askedCapital();
  const matches = optionLabels().filter((label) =>
    countries.find((c) => c.name === label)?.capitals.includes(capital),
  );
  expect(matches).toHaveLength(1);
  return matches[0];
};
const option = (name: string) => screen.getByRole('button', { name });

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(() => {
  vi.useRealTimers();
});

async function startGame(path = '/play/capital-country') {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  const world = vi.fn(fixtureLoaders.world);
  renderApp(path, { loaders: { countries: () => Promise.resolve(countries), world } });
  const group = await screen.findByRole('group', { name: /^Country with the capital/ });
  await waitFor(() => expect(group.querySelector('button')).toHaveFocus());
  return { user, world };
}

describe('Whose capital? game', () => {
  it('plays a round with the number keys', async () => {
    const { user, world } = await startGame();
    expect(screen.getByText('Question 1 of 6')).toBeInTheDocument();
    const asked: string[] = [];
    for (let i = 0; i < 6; i++) {
      asked.push(askedCapital());
      // Exactly one option has the asked capital, also when it is Kingston.
      await user.keyboard(String(optionLabels().indexOf(rightAnswer()) + 1));
      expect(screen.getByRole('status')).toHaveTextContent(/^Correct! The capital of/);
      await user.keyboard('{Enter}'); // "Next" has focus after every answer
    }
    expect(
      screen.getByRole('heading', { name: /^Round complete: 6 of 6 right in / }),
    ).toBeInTheDocument();
    // Every country once; Deltaland by its first capital only.
    expect(asked.sort()).toEqual(
      ['Alpha City', 'Delta Port', 'Gamma Town', 'Kingston', 'Kingston', 'Zeta'].sort(),
    );
    expect(screen.queryByText(/No Capital Land/)).not.toBeInTheDocument();
    // Every round shows the inset map, then the map of the round (ADR 0025).
    expect(world).toHaveBeenCalledTimes(1);
    // The results name each country, with its flag.
    expect(screen.getAllByRole('listitem')[0].querySelector('img.flag')).not.toBeNull();
  });

  it('shows no flags before answering', async () => {
    await startGame();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('explains a wrong answer and waits for "Next"', async () => {
    const { user } = await startGame();
    const capital = askedCapital();
    const right = rightAnswer();
    const wrong = optionLabels().find((label) => label !== right)!;
    const wrongCountry = countries.find((c) => c.name === wrong)!;
    const rightCountry = countries.find((c) => c.name === right)!;

    await user.click(option(wrong));
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent(
      `Not quite: the capital of ${wrong} is ${wrongCountry.capitals[0]}`,
    );
    expect(status).toHaveTextContent(`The capital of ${right} is ${capital}`);
    expect(status.querySelector(`img[src$="/${rightCountry.id}.svg"]`)).not.toBeNull();
    expect(option(`${wrong}, your answer`)).toBeInTheDocument();
    expect(option(`${right}, right answer`)).toBeInTheDocument();

    await act(() => vi.advanceTimersByTime(5000));
    expect(screen.getByText('Question 1 of 6')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next question' })).toHaveFocus();
  });

  // Rendered directly with a fixed question, so the case is tested on every run.
  describe('feedback for a country with several capitals', () => {
    const data = createGameData(countries);
    const question = { targetId: 'DDD', options: ['AAA', 'DDD', 'CCC', 'FFF'] };
    const renderFeedback = (targetId: string, answer: string) =>
      render(
        <CapitalCountryPlay
          data={data}
          config={defaultRoundConfig('capital-country', 'pick')}
          question={{ ...question, targetId }}
          history={[]}
          feedback={{ question, answer, correct: answer === targetId, askedAt: 0, answeredAt: 0 }}
          onAnswer={() => {}}
          onTypedAnswer={() => {}}
        />,
      );
    const all = 'Delta Port (also Delta Hill and Delta Bay)';

    it('asks it by its first capital, and lists all of them when answered right', () => {
      renderFeedback('DDD', 'DDD');
      expect(screen.getByText(/^Which country has the capital/)).toHaveTextContent(
        'Which country has the capital Delta Port?',
      );
      expect(screen.getByRole('status')).toHaveTextContent(
        `Correct! The capital of Deltaland is ${all}.`,
      );
    });

    it('lists all of them when it is the asked country', () => {
      renderFeedback('DDD', 'AAA');
      expect(screen.getByRole('status')).toHaveTextContent(
        `Not quite: the capital of Alphaland is Alpha City. The capital of Deltaland is ${all}.`,
      );
    });

    it('lists all of them when it is the wrongly picked country', () => {
      renderFeedback('AAA', 'DDD');
      expect(screen.getByRole('status')).toHaveTextContent(
        `Not quite: the capital of Deltaland is ${all}. The capital of Alphaland is Alpha City.`,
      );
    });
  });

  it('asks only about the chosen region', async () => {
    await startGame('/play/capital-country?region=europe');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Whose capital? · Europe');
    expect(screen.getByText('Question 1 of 2')).toBeInTheDocument();
    expect(['Alpha City', 'Gamma Town']).toContain(askedCapital());
  });

  // Typing can name any country, also one picking never offers (ADR 0023).
  describe('typed answers', () => {
    const data = createGameData(countries);
    const renderTyped = (targetId: string, typed: string, gameData = data) => {
      const question = { targetId };
      const answer = capitalCountryMode.matchTyped!(typed, question, gameData);
      render(
        <CapitalCountryPlay
          data={gameData}
          config={defaultRoundConfig('capital-country', 'type')}
          question={question}
          history={[]}
          feedback={{
            question,
            answer,
            typed,
            correct: answer === targetId,
            askedAt: 0,
            answeredAt: 0,
          }}
          onAnswer={() => {}}
          onTypedAnswer={() => {}}
        />,
      );
      return answer;
    };

    it('counts the other country with the asked capital, and says so', () => {
      // Kingston is Betaland's and Epsilonia's, as Jamaica's and Norfolk Island's.
      expect(renderTyped('BBB', 'epsilonia')).toBe('BBB');
      expect(screen.getByRole('status')).toHaveTextContent(
        'Correct! The capital of Betaland is Kingston. It is also the capital of Epsilonia.',
      );
    });

    it('counts a country the asked capital only counts for, without calling it its capital', () => {
      // Like Palestine for Jerusalem (ADR 0039).
      const disputed = createGameData(
        countries.map((c) => (c.id === 'CCC' ? { ...c, otherCities: ['Alpha City'] } : c)),
      );
      expect(renderTyped('AAA', 'Gammaland', disputed)).toBe('AAA');
      expect(screen.getByRole('status')).toHaveTextContent(
        /^Correct! The capital of Alphaland is Alpha City\. Gammaland counts too\.$/,
      );
    });

    it('explains a country without a capital plainly', () => {
      expect(renderTyped('AAA', 'No Capital Land')).toBe('NOC');
      expect(screen.getByRole('status')).toHaveTextContent(
        /^Not quite: Alpha City is the capital of Alphaland\.$/,
      );
    });
  });
});
