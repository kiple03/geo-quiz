import { act, render, waitFor } from '@testing-library/react';
import { saveMotionChoice } from '../settings/motion';
import ContourPaper from './ContourPaper';

/** jsdom lays nothing out: give every box a size. */
let size = { width: 400, height: 300 };
let resized: (() => void) | null = null;

beforeEach(() => {
  size = { width: 400, height: 300 };
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => size.width);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => size.height);
  // A ResizeObserver the test can fire.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        resized = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  resized = null;
  saveMotionChoice('device');
});

function linesOf(container: HTMLElement) {
  return [...container.querySelectorAll('svg > path')].map((p) => p.getAttribute('d'));
}

async function drawn(container: HTMLElement) {
  await waitFor(() => expect(container.querySelector('svg > path')).not.toBeNull());
  return container.querySelector('svg')!;
}

describe('ContourPaper', () => {
  it('draws contour lines, index lines, spot heights and the grid, hidden from screen readers', async () => {
    const { container } = render(<ContourPaper name="/scores" />);
    const svg = await drawn(container);

    expect(container.querySelector('.contour-paper')).toHaveAttribute('aria-hidden', 'true');
    expect(svg).toHaveAttribute('width', '400');
    expect(svg).toHaveAttribute('height', '300');
    expect(svg.querySelectorAll('path.contour-index').length).toBeGreaterThan(0);
    expect(svg.querySelectorAll('.contour-spot')).toHaveLength(3);
    const grid = [...svg.querySelectorAll('text.contour-grid')].map((t) => t.textContent);
    expect(grid.slice(0, 4)).toEqual(['A', 'B', 'C', 'D']);
    expect(grid).toContain('1');
  });

  it('gives the same page the same terrain, and another page its own', async () => {
    const first = render(<ContourPaper name="/scores" />);
    await drawn(first.container);
    const again = render(<ContourPaper name="/scores" />);
    await drawn(again.container);
    const other = render(<ContourPaper name="/account" />);
    await drawn(other.container);

    expect(linesOf(again.container)).toEqual(linesOf(first.container));
    expect(linesOf(other.container)).not.toEqual(linesOf(first.container));
  });

  it('draws nothing while nothing is laid out', async () => {
    size = { width: 0, height: 0 };
    const { container } = render(<ContourPaper name="/scores" />);
    await act(async () => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(container.querySelector('svg')).toBeNull();
  });

  it('draws in only with animations on', async () => {
    const off = render(<ContourPaper name="/scores" />);
    expect(await drawn(off.container)).not.toHaveClass('contour-paper-draw');

    saveMotionChoice('on');
    const on = render(<ContourPaper name="/account" />);
    expect(await drawn(on.container)).toHaveClass('contour-paper-draw');
  });

  it('builds again for a new size, without drawing in again', async () => {
    saveMotionChoice('on');
    const { container } = render(<ContourPaper name="/scores" />);
    expect(await drawn(container)).toHaveClass('contour-paper-draw');

    vi.useFakeTimers();
    size = { width: 400, height: 900 };
    act(() => resized!());
    // Debounced: not yet.
    expect(container.querySelector('svg')).toHaveAttribute('height', '300');
    await act(async () => vi.advanceTimersByTimeAsync(200));

    const svg = container.querySelector('svg')!;
    expect(svg).toHaveAttribute('height', '900');
    expect(svg).not.toHaveClass('contour-paper-draw');
  });

  it('draws the new page in when the page changes', async () => {
    saveMotionChoice('on');
    const { container, rerender } = render(<ContourPaper name="/scores" />);
    await drawn(container);
    const before = linesOf(container);

    rerender(<ContourPaper name="/account" />);
    await waitFor(() => {
      const lines = linesOf(container);
      expect(lines.length).toBeGreaterThan(0);
      expect(lines).not.toEqual(before);
    });
    expect(container.querySelector('svg')).toHaveClass('contour-paper-draw');
  });
});
