import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '../../data/api';
import type { LetterResultsApi } from '../../data/letterResults';
import { fakeLetterResultsApi, fixtureCountries } from '../../test/fixtures';
import { logOutFromHeader } from '../../test/accountMenu';
import { renderApp } from '../../test/renderApp';
import { keepLetter, keepLetterGame, keptLetters } from './keptLetters';

/** A has two countries, B one. */
const countries = [
  ...fixtureCountries,
  { ...fixtureCountries[0], id: 'CCC', name: 'Atlantis', latlng: [0, 45] as [number, number] },
];
const loaders = { countries: () => Promise.resolve(countries) };
const ann = { getSession: () => Promise.resolve({ username: 'Ann' }) };
const totals = (letter: string) => (letter === 'A' ? 2 : 1);

const field = () => screen.findByRole('textbox', { name: /Country starting with/ });
const type = async (name: string) => userEvent.type(await field(), name);
const cell = (name: string) => screen.findByRole('link', { name });
const found = () =>
  within(screen.getByRole('list', { name: 'Countries found' }))
    .queryAllByRole('listitem')
    .map((item) => item.textContent);

describe('the collection', () => {
  it('shows every letter with its countries, and plays the one pressed', async () => {
    renderApp('/games/a-to-z', { loaders });
    expect(await cell('A, 2 countries')).toHaveAttribute('href', '/play/a-to-z?letter=A');
    expect(await cell('B, 1 country')).toBeInTheDocument();
    expect(screen.getByText('Pick a letter, name its countries.')).toBeInTheDocument();
    expect(screen.queryByText('The whole world')).not.toBeInTheDocument();
    expect(screen.queryByText(/to keep your letters/)).not.toBeInTheDocument();
  });

  it('shows what a logged-out player has, and says where it can be kept', async () => {
    keepLetter('A', 1, undefined);
    keepLetter('B', 1, undefined);
    renderApp('/games/a-to-z', { loaders });
    expect(await cell('A, 1 of 2 countries')).toBeInTheDocument();
    expect(await cell('B, collected')).toBeInTheDocument();
    expect(screen.getByText(/to keep your letters in your account/)).toBeInTheDocument();
  });

  it('saves them once logged in, and joins them with the account’s', async () => {
    keepLetter('A', 1, undefined);
    const api = fakeLetterResultsApi([{ letter: 'B', found: 1, collected: true }], totals);
    const add = vi.fn(api.add);
    renderApp('/games/a-to-z', { loaders, auth: ann, letterResults: { ...api, add } });
    expect(await cell('B, collected')).toBeInTheDocument();
    expect(await cell('A, 1 of 2 countries')).toBeInTheDocument();
    expect(add).toHaveBeenCalledWith({ A: 1 });
    expect(keptLetters('Ann')).toEqual({});
  });

  it('keeps them if the server can’t be reached, and says the saved ones are missing', async () => {
    keepLetter('A', 1, undefined);
    const fails = () => Promise.reject(new ApiError('No', { status: 0, reachedApi: false }));
    renderApp('/games/a-to-z', { loaders, auth: ann, letterResults: { add: fails, mine: fails } });
    expect(await screen.findByText(/can’t be shown right now/)).toBeInTheDocument();
    expect(await cell('A, 1 of 2 countries')).toBeInTheDocument();
    expect(keptLetters('Ann')).toEqual({ A: 1 });
  });

  it('says so when all are collected', async () => {
    keepLetter('A', 2, undefined);
    keepLetter('B', 1, undefined);
    renderApp('/games/a-to-z', { loaders });
    expect(await screen.findByText('The whole world')).toBeInTheDocument();
  });
});

describe('playing a letter', () => {
  it('fills the places in the order they are found', async () => {
    renderApp('/play/a-to-z?letter=A', { loaders });
    await field();
    expect(document.querySelectorAll('.letter-place-unknown')).toHaveLength(2);
    expect(found()).toEqual([]);
    await type('Atlantis');
    expect(found()).toEqual(['Atlantis']);
    expect(screen.getByText('✓ Atlantis')).toBeInTheDocument();
    expect(document.querySelectorAll('.letter-place-unknown')).toHaveLength(1);
    expect(await field()).toHaveValue('');
    expect(await field()).toHaveFocus();
    await type('Betaland');
    expect(screen.getByText('Betaland is under B')).toBeInTheDocument();
  });

  it('gives a misspelled name with Enter, and counts it with Tab', async () => {
    renderApp('/play/a-to-z?letter=A', { loaders });
    await type('Alphalend{Enter}');
    expect(screen.getByRole('button', { name: 'Alphaland' })).toBeInTheDocument();
    expect(found()).toEqual([]);
    await userEvent.tab();
    expect(found()).toEqual(['Alphaland']);
  });

  it('collects the letter with its last country, saves and counts it', async () => {
    const api = fakeLetterResultsApi([], totals);
    const add = vi.fn(api.add);
    const countGame = vi.fn(api.countGame);
    const letterResults: LetterResultsApi = { ...api, add, countGame };
    renderApp('/play/a-to-z?letter=B', { loaders, auth: ann, letterResults });
    await type('Betaland');
    expect(await screen.findByRole('button', { name: 'Play B again' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'All letters' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Betaland/ })).toBeInTheDocument();
    expect(add).toHaveBeenCalledWith({ B: 1 });
    expect(countGame).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('button', { name: /^Play A/ }));
    expect(await screen.findByText('0 of 2')).toBeInTheDocument();
    expect(await field()).toHaveFocus();
  });

  it('opens a collected letter without its countries', async () => {
    keepLetter('B', 1, undefined);
    renderApp('/play/a-to-z?letter=B', { loaders });
    expect(await screen.findByRole('link', { name: 'All letters' })).toHaveAttribute(
      'href',
      '/games/a-to-z',
    );
    expect(screen.queryByText('Betaland')).not.toBeInTheDocument();
    expect(document.querySelectorAll('.letter-place-unknown')).toHaveLength(1);
    await userEvent.click(screen.getByRole('button', { name: 'Play B again' }));
    expect(await field()).toHaveFocus();
  });

  it('asks before giving up, then shows what was missed and keeps the result', async () => {
    renderApp('/play/a-to-z?letter=A', { loaders });
    await type('Atlantis');
    await userEvent.click(screen.getByRole('button', { name: 'Give up' }));
    expect(screen.getByRole('alert')).toHaveTextContent('your result is saved');
    expect(screen.getByRole('button', { name: 'Keep going' })).toHaveFocus();
    await userEvent.click(screen.getByRole('button', { name: 'Give up' }));
    const names = within(screen.getByRole('list', { name: 'The countries' }));
    expect(names.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Atlantis',
      'Alphaland (missed)',
    ]);
    expect(keptLetters(undefined)).toEqual({ A: 1 });
    expect(screen.getByRole('link', { name: 'All letters' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Play A again' }));
    expect(found()).toEqual([]);
  });

  it('goes on after a reload', async () => {
    keepLetterGame({ letter: 'A', found: ['CCC'] }, undefined);
    renderApp('/play/a-to-z?letter=A', { loaders });
    await field();
    expect(found()).toEqual(['Atlantis']);
  });

  it('goes on when it turns out late who is logged in', async () => {
    let online = false;
    const getSession = () =>
      online ? Promise.resolve({ username: 'Ann' }) : Promise.reject(new Error('Down'));
    const mine = vi.fn(() => new Promise<never>(() => undefined));
    const add = vi.fn(mine);
    renderApp('/play/a-to-z?letter=A', {
      loaders,
      auth: { getSession },
      letterResults: { mine, add },
    });
    await type('Atlantis');
    online = true;
    fireEvent.focus(window);
    await waitFor(() => expect(add).toHaveBeenCalledWith({ A: 1 }));
    expect(found()).toEqual(['Atlantis']);
  });

  it('keeps a player’s letter theirs when their login ends', async () => {
    const expired = () => Promise.reject(new ApiError('Log in', { status: 401, reachedApi: true }));
    const first = fakeLetterResultsApi([], totals);
    const letterResults = { ...first, add: vi.fn(expired) };
    renderApp('/play/a-to-z?letter=B', { loaders, auth: ann, letterResults });
    await type('Betaland');
    await userEvent.click(await screen.findByRole('button', { name: /^Play A/ }));
    expect(await screen.findByRole('link', { name: 'Log in' })).toBeInTheDocument();
    await type('Atlantis');
    expect(keptLetters('Ann')).toEqual({ A: 1, B: 1 });
    expect(keptLetters('Bob')).toEqual({});
  });

  it('keeps it theirs also when a reload comes after their login ended', async () => {
    keepLetterGame({ letter: 'A', found: [] }, 'Ann');
    renderApp('/play/a-to-z?letter=A', { loaders });
    await type('Atlantis');
    expect(keptLetters('Ann')).toEqual({ A: 1 });
    expect(keptLetters('Bob')).toEqual({});
  });

  it('leaves for the collection when its player logs out, which keeps what they found', async () => {
    renderApp('/play/a-to-z?letter=A', { loaders, auth: ann });
    await type('Alphaland');
    await logOutFromHeader(userEvent.setup());
    expect(await cell('A, 2 countries')).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(keptLetters('Ann')).toEqual({ A: 1 });
    expect(keptLetters(undefined)).toEqual({});
    // Another letter is the logged-out player's own.
    await userEvent.click(await cell('B, 1 country'));
    await type('Betaland');
    expect(keptLetters(undefined)).toEqual({ B: 1 });
  });

  it('never lets a slow older answer replace a newer one', async () => {
    let slow: (saved: []) => void = () => undefined;
    const api = fakeLetterResultsApi([], totals);
    const mine = vi.fn(api.mine).mockImplementationOnce(() => new Promise((done) => (slow = done)));
    renderApp('/games/a-to-z', { loaders, auth: ann, letterResults: { ...api, mine } });
    await waitFor(() => expect(mine).toHaveBeenCalled());
    // Not known yet: the letter is played meanwhile, from another page of the game.
    await userEvent.click(screen.getByRole('link', { name: 'Settings' }));
    keepLetter('B', 1, 'Ann');
    // Pressed again, it goes back.
    await userEvent.click(screen.getByRole('link', { name: 'Settings' }));
    expect(await cell('B, collected')).toBeInTheDocument();
    await act(async () => slow([]));
    await userEvent.click(screen.getByRole('link', { name: 'Settings' }));
    mine.mockImplementation(() => new Promise(() => undefined));
    await userEvent.click(screen.getByRole('link', { name: 'Settings' }));
    expect(await cell('B, collected')).toBeInTheDocument();
  });

  it('ends though a question is open, which goes away', async () => {
    const countGame = vi.fn(() => Promise.resolve());
    renderApp('/play/a-to-z?letter=A', { loaders, letterResults: { countGame } });
    await type('Atlantis');
    await userEvent.click(screen.getByRole('button', { name: 'Give up' }));
    await type('Alphaland');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Give up' })).toBeDisabled();
    expect(await screen.findByRole('button', { name: 'Play A again' })).toBeInTheDocument();
    expect(countGame).toHaveBeenCalledTimes(1);
  });

  it('leads to the collection for a letter no country begins with', async () => {
    renderApp('/play/a-to-z?letter=X', { loaders });
    expect(await cell('A, 2 countries')).toBeInTheDocument();
  });
});

describe('leaving a letter', () => {
  it('asks once something is found, and stays or goes', async () => {
    renderApp('/play/a-to-z?letter=A', { loaders });
    await type('Atlantis');
    const home = () => screen.getByRole('link', { name: 'Settings' });
    await userEvent.click(home());
    expect(screen.getByRole('alertdialog', { name: 'Leave A?' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Keep going' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(found()).toEqual(['Atlantis']);
    await userEvent.click(home());
    await userEvent.click(screen.getByRole('button', { name: 'Leave' }));
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    expect(keptLetters(undefined)).toEqual({ A: 1 });
  });

  it('asks on the browser’s Back', async () => {
    renderApp('/play/a-to-z?letter=A', { loaders });
    await type('Atlantis');
    act(() => history.back());
    expect(await screen.findByRole('alertdialog', { name: 'Leave A?' })).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('alertdialog'), { key: 'Escape' });
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('goes at once while nothing is found', async () => {
    renderApp('/play/a-to-z?letter=A', { loaders });
    await field();
    await userEvent.click(screen.getByRole('link', { name: 'Settings' }));
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument(),
    );
  });
});
