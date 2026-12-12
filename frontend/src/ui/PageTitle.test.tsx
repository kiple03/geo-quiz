import { render } from '@testing-library/react';
import PageTitle from './PageTitle';
import { HOME_TITLE, pageTitle } from './titles';

describe('pageTitle', () => {
  it('puts the parts first and the site last, leaving out empty ones', () => {
    expect(pageTitle('Find the country', 'Europe')).toBe('Find the country · Europe — Paper Globe');
    expect(pageTitle('All rounds', undefined, 'My scores')).toBe(
      'All rounds · My scores — Paper Globe',
    );
    expect(pageTitle()).toBe(HOME_TITLE);
  });
});

describe('PageTitle', () => {
  it('sets the tab title while shown, and the home title once gone', () => {
    const { rerender, unmount } = render(<PageTitle title="Settings — Paper Globe" />);
    expect(document.title).toBe('Settings — Paper Globe');

    rerender(<PageTitle title="Account — Paper Globe" />);
    expect(document.title).toBe('Account — Paper Globe');

    unmount();
    expect(document.title).toBe(HOME_TITLE);
  });

  it('shows an `over` title before the page’s, also when the page’s is set again', () => {
    const { rerender } = render(
      <>
        <PageTitle title="Game" />
        <PageTitle title="Results" over />
      </>,
    );
    expect(document.title).toBe('Results');

    // The page's title changes, so it is set after the results' one: `over` still wins.
    rerender(
      <>
        <PageTitle title="Game, renamed" />
        <PageTitle title="Results" over />
      </>,
    );
    expect(document.title).toBe('Results');

    rerender(<PageTitle title="Game, renamed" />);
    expect(document.title).toBe('Game, renamed');
  });
});
