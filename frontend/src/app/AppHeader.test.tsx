import { act, screen, within } from '@testing-library/react';
import { renderApp } from '../test/renderApp';

const header = () => screen.getByRole('banner');

describe('AppHeader', () => {
  it('leaves "Paper Globe" to the home page’s own title', async () => {
    renderApp('/');
    await screen.findByRole('navigation', { name: 'Account' });
    expect(within(header()).queryByRole('link', { name: 'Paper Globe' })).not.toBeInTheDocument();
  });

  it('links "Paper Globe" back to the menu with the chosen region on other pages', async () => {
    renderApp('/leaderboard/map-click?region=europe');
    expect(within(header()).getByRole('link', { name: 'Paper Globe' })).toHaveAttribute(
      'href',
      '/?region=europe',
    );
  });

  it('marks Leaderboard as the current page on a board', async () => {
    renderApp('/leaderboard/capital?region=asia');
    const link = await within(header()).findByRole('link', { name: 'Leaderboard' });
    expect(link).toHaveAttribute('aria-current', 'page');
    expect(link).toHaveAttribute('href', '/leaderboard');
  });

  it.each(['/me', '/scores', '/scores/capital'])('marks Discoveries on %s', async (path) => {
    renderApp(path);
    expect(await within(header()).findByRole('link', { name: 'Discoveries' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('does not mark Leaderboard elsewhere', async () => {
    renderApp('/scores');
    expect(await within(header()).findByRole('link', { name: 'Leaderboard' })).not.toHaveAttribute(
      'aria-current',
    );
  });

  it('gives every button an icon and its word (ADR 0061)', async () => {
    renderApp('/settings');
    for (const name of ['Discoveries', 'Leaderboard', 'Settings', 'Log in']) {
      const link = await within(header()).findByRole('link', { name });
      expect(link).toHaveTextContent(name);
      expect(link.querySelector('svg[aria-hidden="true"]'), name).not.toBeNull();
    }
  });

  it('stays at the top everywhere but on the home page and in a round (ADR 0040)', async () => {
    for (const [path, fixed] of [
      ['/', false],
      ['/play/map-click', false],
      ['/games/map-click', true],
      ['/leaderboard/map-click', true],
      ['/account', true],
      ['/nowhere', true],
    ] as const) {
      const { unmount } = renderApp(path);
      await act(async () => {});
      expect(header().classList.contains('app-header--fixed'), path).toBe(fixed);
      unmount();
    }
  });
});
