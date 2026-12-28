import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, Route, Routes, useNavigate, useSearchParams } from 'react-router';
import { usePageScroll } from './pageScroll';

const page = document.documentElement;

/** The player scrolls the page. */
function scrollPage(y: number) {
  page.scrollTop = y;
  act(() => void window.dispatchEvent(new Event('scroll')));
}

function Pages() {
  usePageScroll();
  const navigate = useNavigate();
  const [, setSearchParams] = useSearchParams();
  return (
    <>
      <Link to="/games/a">Open a game</Link>
      <button onClick={() => setSearchParams('region=europe', { replace: true })}>Chip</button>
      <button onClick={() => void navigate('/games/b', { replace: true })}>Mode chip</button>
      <Link to="/play/a">Play</Link>
      <button onClick={() => void navigate('/login', { replace: true })}>Redirect</button>
      <button onClick={() => void navigate(-1)}>Back</button>
      <Routes>
        <Route path="*" element={null} />
      </Routes>
    </>
  );
}

function renderPages() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <Pages />
    </MemoryRouter>,
  );
}

const click = (name: string) => userEvent.click(screen.getByText(name));

afterEach(() => {
  page.scrollTop = 0;
});

describe('usePageScroll', () => {
  it('opens a new page at the top, and puts the old one back on Back', async () => {
    renderPages();
    scrollPage(340);
    await click('Open a game');
    expect(page.scrollTop).toBe(0);

    scrollPage(120);
    await click('Back');
    expect(page.scrollTop).toBe(340);
  });

  it('leaves the page alone when a chip changes the URL', async () => {
    renderPages();
    scrollPage(200);
    await click('Chip');
    expect(page.scrollTop).toBe(200);

    // A start screen's question chips change the path, within /games.
    await click('Open a game');
    scrollPage(150);
    await click('Mode chip');
    expect(page.scrollTop).toBe(150);
  });

  it('opens the page of a redirect at the top', async () => {
    renderPages();
    scrollPage(200);
    await click('Redirect');
    expect(page.scrollTop).toBe(0);
  });

  it('opens a round at the top on Back: its results may have been scrolled', async () => {
    renderPages();
    await click('Play');
    scrollPage(900);
    await click('Open a game');
    scrollPage(120);
    await click('Back');
    expect(page.scrollTop).toBe(0);
  });

  it('puts the page back after a reload', async () => {
    const first = renderPages();
    await click('Open a game');
    await click('Back');
    scrollPage(260);
    window.dispatchEvent(new Event('pagehide'));
    first.unmount();
    page.scrollTop = 0;

    renderPages();
    expect(page.scrollTop).toBe(260);
  });

  it('opens a fresh visit at the top, whatever an earlier visit left', () => {
    sessionStorage.setItem('geo-quiz:scroll', JSON.stringify([['default /', 260]]));
    // Not a spy: whether jsdom's window has this function depends on Vitest's pool.
    vi.stubGlobal('performance', { getEntriesByType: () => [{ type: 'navigate' }] });
    page.scrollTop = 0;
    renderPages();
    expect(page.scrollTop).toBe(0);
    vi.unstubAllGlobals();
  });
});
