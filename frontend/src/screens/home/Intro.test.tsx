import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useNavigate } from 'react-router';
import { introSeen } from '../../settings/intro';
import { renderApp } from '../../test/renderApp';

const intro = (name: string) => screen.findByRole('dialog', { name });
const noIntro = () => expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
const part = (name: string) => document.querySelector(`[data-intro="${name}"]`)!;
const isInert = (element: Element) => element.closest('[inert]') !== null;
const introLink = () => screen.getByRole('link', { name: 'Show the intro' });
const closeLink = () => screen.getByRole('link', { name: 'Close the intro' });
const asAnn = { getSession: () => Promise.resolve({ username: 'Ann' }) };

function BackButton() {
  const navigate = useNavigate();
  return <button onClick={() => void navigate(-1)}>Browser back</button>;
}

describe('Intro (ADR 0051)', () => {
  it('takes a first visit through the region, the games and the header, then never again', async () => {
    const user = userEvent.setup();
    const { unmount } = renderApp('/', { firstVisit: true, auth: asAnn });
    const first = await intro('Pick a region');
    expect(first).toHaveFocus();
    expect(first).toHaveAccessibleDescription(/part of it.*Step 1 of 3/);
    expect(isInert(part('region'))).toBe(false);
    expect(isInert(part('games'))).toBe(true);
    expect(isInert(screen.getByLabelText('Settings'))).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await intro('Pick a game')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next' })).toHaveFocus();
    expect(isInert(part('games'))).toBe(false);
    expect(isInert(part('region'))).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await intro('Good to know')).toBeInTheDocument();
    expect(isInert(screen.getByLabelText('Settings'))).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Start exploring' }));
    noIntro();
    expect(document.querySelector('.app-shell [inert]:not(.fold-menu)')).toBeNull();

    unmount();
    renderApp('/', { firstVisit: true });
    await act(async () => {});
    noIntro();
  });

  it('lets the player pick a region during the first step', async () => {
    const user = userEvent.setup();
    renderApp('/settings');
    await user.click(introLink());
    await intro('Pick a region');
    await user.click(screen.getByRole('radio', { name: 'Asia' }));
    expect(screen.getByRole('radio', { name: 'Asia' })).toBeChecked();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('ends with Skip or Escape', async () => {
    const user = userEvent.setup();
    renderApp('/', { firstVisit: true });
    await intro('Pick a region');
    await user.click(screen.getByRole('button', { name: 'Skip' }));
    noIntro();
    await user.click(introLink());
    await intro('Pick a region');
    await user.keyboard('{Escape}');
    noIntro();
    expect(introLink()).toHaveFocus();
    expect(screen.getByRole('heading', { level: 1, name: 'Paper Globe' })).toBeInTheDocument();
  });

  it('tells a player who is not logged in to keep their scores, and offers to log in', async () => {
    const user = userEvent.setup();
    renderApp('/?region=europe', { firstVisit: true });
    await intro('Pick a region');
    await screen.findByText('Log in to start your globe');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    const card = await intro('Keep your scores');
    expect(card).toHaveAccessibleDescription(/play without.*Step 3 of 3/);
    expect(isInert(screen.getByRole('link', { name: 'Register' }))).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    noIntro();
    expect(document.querySelector('.app-shell [inert]')).toBeNull();
    expect(introLink()).not.toHaveClass('is-current');
  });

  it('is closed by the folded map that opened it, at any step', async () => {
    const user = userEvent.setup();
    renderApp('/');
    await user.click(introLink());
    await intro('Pick a region');
    expect(closeLink()).toHaveClass('is-current');
    expect(isInert(closeLink())).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(closeLink());
    noIntro();
    expect(introLink()).toHaveFocus();
    expect(introLink()).not.toHaveClass('is-current');
    expect(screen.getByRole('heading', { level: 1, name: 'Paper Globe' })).toBeInTheDocument();
  });

  it.each([
    ['the folded map', () => closeLink()],
    ['Skip', () => screen.getByRole('button', { name: 'Skip' })],
  ])('goes back to the page it was opened from, closed with %s', async (_, button) => {
    const user = userEvent.setup();
    renderApp('/settings');
    await user.click(introLink());
    await intro('Pick a region');
    await user.click(screen.getByRole('radio', { name: 'Asia' }));
    await user.click(button());
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    noIntro();
    expect(introLink()).toHaveFocus();
  });

  it('shows again from the folded map of another page, with the region kept', async () => {
    const user = userEvent.setup();
    renderApp('/games/capital?region=europe');
    await user.click(introLink());
    await intro('Pick a region');
    expect(screen.getByRole('radio', { name: 'Europe' })).toBeChecked();
  });

  it('does not come back with Back, after a game was opened from it', async () => {
    const user = userEvent.setup();
    renderApp('/settings', { beside: <BackButton /> });
    await user.click(introLink());
    await intro('Pick a region');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('link', { name: /find the country/i }));
    await user.click(screen.getByRole('button', { name: 'Browser back' }));
    expect(screen.getByRole('radio', { name: 'Whole world' })).toBeChecked();
    noIntro();
  });

  it('stays away from the note about a deleted account, for the next visit', async () => {
    renderApp({ pathname: '/', state: { accountDeleted: true } }, { firstVisit: true });
    await act(async () => {});
    expect(screen.getByText('Your account was deleted.')).toHaveFocus();
    noIntro();
    expect(introSeen()).toBe(false);
  });
});
