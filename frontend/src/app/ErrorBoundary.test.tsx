import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { AuthProvider } from '../auth/AuthProvider';
import { startRound } from '../game/engine/round';
import { keepPlayingRound } from '../game/pendingRound';
import { fakeAuthApi } from '../test/fixtures';
import ErrorBoundary from './ErrorBoundary';
import { reloadPage } from './reloadPage';

vi.mock('./reloadPage', () => ({ reloadPage: vi.fn() }));

function Broken(): never {
  throw new Error('Kaboom');
}

function renderBroken(path = '/') {
  return render(
    <AuthProvider api={fakeAuthApi()}>
      <MemoryRouter initialEntries={[path]}>
        <ErrorBoundary resetKey="1">
          <Broken />
        </ErrorBoundary>
      </MemoryRouter>
    </AuthProvider>,
  );
}

function keepARound() {
  const state = startRound(
    {
      modeId: 'map-click',
      answerMethod: 'click',
      questionCount: 10,
      autoAdvanceMs: null,
      regions: [],
      territories: false,
    },
    [{ targetId: 'AAA' }],
    1000,
  );
  keepPlayingRound('round-1', state);
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

// In afterEach, so a failing assertion can't leave console.error muted for later tests.
afterEach(() => {
  vi.restoreAllMocks();
  vi.mocked(reloadPage).mockClear();
});

describe('ErrorBoundary', () => {
  it('shows the error page with the focus on its heading instead of a blank page', async () => {
    renderBroken();
    const heading = screen.getByRole('heading', { name: 'Run aground' });
    await act(async () => {});
    expect(heading).toHaveFocus();
    expect(document.title).toBe('Something went wrong — Geo Quiz');
    expect(screen.getByText(/It was nothing you did/)).toBeInTheDocument();
  });

  it('tries again by loading the page again', async () => {
    const user = userEvent.setup();
    renderBroken();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(reloadPage).toHaveBeenCalledOnce();
  });

  it('goes back to the atlas', () => {
    renderBroken();
    expect(screen.getByRole('link', { name: 'Back to the atlas' })).toHaveAttribute('href', '/');
  });

  it("keeps the error's own message in closed details", async () => {
    const user = userEvent.setup();
    renderBroken();
    const details = screen.getByText('Details for a bug report').closest('details');
    expect(details).not.toHaveAttribute('open');
    expect(screen.getByText('Kaboom')).not.toBeVisible();
    await user.click(screen.getByText('Details for a bug report'));
    expect(screen.getByText('Kaboom')).toBeVisible();
  });

  it('says a round being played is kept, on its play page', () => {
    keepARound();
    renderBroken('/play/map-click');
    expect(screen.getByText(/Your round is kept/)).toBeInTheDocument();
  });

  it('says nothing of a round on other pages, or without one', () => {
    keepARound();
    const { unmount } = renderBroken('/scores');
    expect(screen.queryByText(/Your round is kept/)).not.toBeInTheDocument();
    unmount();
    sessionStorage.clear();
    renderBroken('/play/map-click');
    expect(screen.queryByText(/Your round is kept/)).not.toBeInTheDocument();
  });

  it('renders its children when nothing fails', () => {
    render(
      <MemoryRouter>
        <ErrorBoundary resetKey="1">
          <p>All good</p>
        </ErrorBoundary>
      </MemoryRouter>,
    );
    expect(screen.getByText('All good')).toBeInTheDocument();
  });
});
