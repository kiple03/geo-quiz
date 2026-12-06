import { screen, within } from '@testing-library/react';
import { renderApp } from '../test/renderApp';

const header = () => screen.getByRole('banner');

describe('AppHeader', () => {
  it('leaves "Geo Quiz" to the home page’s own title', async () => {
    renderApp('/');
    await screen.findByRole('navigation', { name: 'Account' });
    expect(within(header()).queryByRole('link', { name: 'Geo Quiz' })).not.toBeInTheDocument();
  });

  it('links "Geo Quiz" back to the menu with the chosen region on other pages', async () => {
    renderApp('/leaderboard/map-click?region=europe');
    expect(within(header()).getByRole('link', { name: 'Geo Quiz' })).toHaveAttribute(
      'href',
      '/?region=europe',
    );
  });

  it('marks Leaderboard as the current page on a board', async () => {
    renderApp('/leaderboard/capital?region=asia');
    const link = within(await screen.findByRole('navigation', { name: 'Main' })).getByRole('link', {
      name: 'Leaderboard',
    });
    expect(link).toHaveAttribute('aria-current', 'page');
    expect(link).toHaveAttribute('href', '/leaderboard/capital?region=asia');
  });

  it('does not mark Leaderboard elsewhere', async () => {
    renderApp('/scores');
    expect(
      within(await screen.findByRole('navigation', { name: 'Main' })).getByRole('link', {
        name: 'Leaderboard',
      }),
    ).not.toHaveAttribute('aria-current');
  });
});
