import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { GameData } from '../../data/load';
import type { Outlines } from '../../data/outlines';
import type { Country } from '../../data/types';
import { fakeClock } from '../../test/clock';
import { fixtureCountries } from '../../test/fixtures';
import { renderApp } from '../../test/renderApp';
import { findGameMode } from '../modes/registry';
import { leaderboardLink } from '../settings';

fakeClock();

const base = fixtureCountries[0];
const place = (id: string, name: string): Country => ({ ...base, id, name, region: 'Europe' });
const countries = [
  place('AAA', 'Alphaland'),
  place('BBB', 'Betaland'),
  place('CCC', 'Gammaland'),
  place('DDD', 'Deltaland'),
  place('EEE', 'Epsilonia'),
  // Has no good shape in the real data, so it is never asked or offered.
  place('NRU', 'Nauru'),
];
/** Each country's shape is as wide as its place in the list, so a test can tell them apart. */
const widthOf = (i: number) => 100 * (i + 1);
const outlines: Outlines = new Map(
  countries
    .slice(0, 5)
    .map(({ id }, i) => [id, { width: widthOf(i), height: 1000, d: 'M0 0h9v9z' }]),
);
const countryOf = (container: Element) => {
  const [, , width] = container.querySelector('svg')!.getAttribute('viewBox')!.split(' ');
  return countries[(Number(width) - 52) / 100 - 1];
};

async function start(path: string, group: string | RegExp) {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  renderApp(path, {
    loaders: {
      countries: () => Promise.resolve(countries),
      outlines: () => Promise.resolve(outlines),
    },
  });
  await screen.findByRole(path.includes('type') ? 'textbox' : 'group', { name: group });
  return user;
}

describe('Name the outline', () => {
  const sheet = () => screen.getByRole('img', { name: /outline/i });

  it('plays a round, keeps the shape after an answer, and shows the map with the results', async () => {
    const user = await start('/play/outline-name', 'Country with this outline');
    for (let i = 0; i < 5; i++) {
      expect(sheet()).toHaveAccessibleName('The outline to name');
      const { name } = countryOf(sheet());
      expect(name).not.toBe('Nauru');
      await user.click(screen.getByRole('button', { name }));
      expect(screen.getByRole('status')).toHaveTextContent(`Correct: ${name}.`);
      expect(sheet()).toHaveAccessibleName(`Outline of ${name}`);
      expect(document.querySelector('.inset-map')).toBeNull();
      await user.keyboard('{Enter}'); // "Next" has focus after every answer
    }
    expect(
      screen.getByRole('heading', { name: /^Round complete: 5 of 5 right in / }),
    ).toBeInTheDocument();
    expect(document.querySelector('.round-map')).not.toBeNull();
    const [row] = within(screen.getByRole('list', { name: 'Every question' })).getAllByRole(
      'listitem',
    );
    expect(row.querySelector('.outline-thumb')).not.toBeNull();
    // It counts on no globe, so the note doesn't promise it (ADR 0076).
    expect(await screen.findByText(/to save this round/)).not.toHaveTextContent('globe');
  });

  it('shows both shapes and names after a wrong answer', async () => {
    const user = await start('/play/outline-name', 'Country with this outline');
    const asked = countryOf(sheet());
    const wrong = countries.find(
      ({ id, name }) => id !== asked.id && screen.queryByRole('button', { name }),
    )!;
    await user.click(screen.getByRole('button', { name: wrong.name }));
    expect(screen.getByRole('status')).toHaveTextContent(`Not quite. The answer is ${asked.name}.`);
    expect(sheet()).toHaveAccessibleName(
      `Outline of ${asked.name}, beside your answer, ${wrong.name}`,
    );
    const [right, answered] = sheet().children;
    expect([countryOf(right), right.textContent]).toEqual([asked, `✓ ${asked.name}`]);
    expect([countryOf(answered), answered.textContent]).toEqual([wrong, `✗ ${wrong.name}`]);
    // The next question has one shape again.
    await user.keyboard('{Enter}');
    expect(sheet()).toHaveAccessibleName('The outline to name');
  });

  it.each(['nowhere', 'Nauru'])('keeps the one shape after typing "%s"', async (text) => {
    const user = await start('/play/outline-name?answer=type', 'Country with this outline');
    const { name } = countryOf(sheet());
    await user.type(screen.getByRole('textbox'), `${text}{Enter}`);
    expect(screen.getByRole('status')).toHaveTextContent('Not quite.');
    expect(sheet()).toHaveAccessibleName(`Outline of ${name}`);
  });

  it('takes a typed name', async () => {
    const user = await start('/play/outline-name?answer=type', 'Country with this outline');
    const { name } = countryOf(sheet());
    await user.type(screen.getByRole('textbox'), `${name.toLowerCase()}{Enter}`);
    expect(screen.getByRole('status')).toHaveTextContent(`Correct: ${name}.`);
  });
});

describe('The example on the start screen', () => {
  it.each([
    [[], 'ITA'],
    [['Africa'], 'ZAF'],
    [['Oceania'], 'NZL'],
    [['Oceania', 'Africa'], 'NZL'],
  ])('asks about a country with a clear shape: %j', (regions, asked) => {
    const dots = { width: 9, height: 9, d: 'M0 0h1v1z', scattered: true } as const;
    const example = findGameMode('outline-pick')!.example!(
      { countries, datasets: { outlines: new Map([['AAA', dots]]) } } as unknown as GameData,
      regions,
    );
    expect(example.asked).toBe(asked);
    expect(example.from.map(({ id }) => id)).not.toContain('AAA');
  });
});

describe('Pick the outline', () => {
  it('gives nothing away while asking, and names every shape after the answer', async () => {
    const user = await start('/play/outline-pick', /^Outline of/);
    const group = screen.getByRole('group', { name: /^Outline of/ });
    const buttons = within(group).getAllByRole('button');
    await waitFor(() => expect(buttons[0]).toHaveFocus());
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual([
      'Outline 1',
      'Outline 2',
      'Outline 3',
      'Outline 4',
    ]);
    const asked = group.getAttribute('aria-label')!.replace('Outline of ', '');
    const wrong = buttons.findIndex((b) => countryOf(b).name !== asked);
    const { name } = countryOf(buttons[wrong]);
    await user.keyboard(String(wrong + 1));
    expect(screen.getByRole('status')).toHaveTextContent(`Not quite: you picked ${name}.`);
    expect(screen.getByRole('button', { name: `${name}, your answer` })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: `${asked}, right answer` })).toBeInTheDocument();
  });
});

describe('The leaderboard of Outlines', () => {
  it('is only for naming, picking from four', () => {
    expect(leaderboardLink('outline-name', 'pick', ['Asia'])?.pathname).toBe(
      '/leaderboard/outline-name',
    );
    expect(leaderboardLink('outline-name', 'type', [])).toBeUndefined();
    expect(leaderboardLink('outline-pick', 'pick', [])).toBeUndefined();
  });

  it('says on the start screen which rounds are on none', async () => {
    renderApp('/games/outline-name?answer=type');
    expect(await screen.findByText(/are on no leaderboard/)).toBeInTheDocument();
  });

  it('opens from a link to a question without one, and has no choices', async () => {
    renderApp('/leaderboard/outline-pick');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Outlines Name the outline' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: 'Typing' })).toBeNull();
    expect(screen.queryByRole('radio', { name: 'Pick the outline' })).toBeNull();
  });
});
