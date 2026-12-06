import { act, render, waitFor } from '@testing-library/react';
import { contours } from 'd3-contour';
import { saveMotionChoice } from '../settings/motion';
import ContourPaper from './ContourPaper';

// Count the strips built: one d3-contour generator per strip.
vi.mock('d3-contour', async (importOriginal) => {
  const real = await importOriginal<typeof import('d3-contour')>();
  return { contours: vi.fn(real.contours) };
});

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
  return [...container.querySelectorAll('.contour-tile > path')].map((p) => p.getAttribute('d'));
}

async function drawn(container: HTMLElement) {
  await waitFor(() => expect(container.querySelector('.contour-tile > path')).not.toBeNull());
  return container.querySelector('.contour-paper')!;
}

describe('ContourPaper', () => {
  it('draws contour lines, index lines, spot heights and the grid, hidden from screen readers', async () => {
    const { container } = render(<ContourPaper name="/scores" />);
    const paper = await drawn(container);

    expect(paper).toHaveAttribute('aria-hidden', 'true');
    // Lines in whole tiles, at least as tall as the box (the rest is clipped), so a page
    // that grows a little needs no new build.
    const tiles = paper.querySelectorAll('svg.contour-tile');
    expect(tiles).toHaveLength(1);
    expect(tiles[0]).toHaveAttribute('width', '400');
    expect(tiles[0]).toHaveAttribute('height', '1024');
    expect(paper.querySelectorAll('path.contour-index').length).toBeGreaterThan(0);
    // Each level carries its longest ring's length, for drawing in.
    const line = paper.querySelector<SVGPathElement>('.contour-tile > path')!;
    expect(Number(line.style.getPropertyValue('--contour-length'))).toBeGreaterThan(0);
    const marks = paper.querySelector('svg.contour-marks')!;
    expect(marks).toHaveAttribute('height', '1024');
    expect(marks.querySelectorAll('.contour-spot').length).toBeGreaterThan(0);
    const grid = [...marks.querySelectorAll('text.contour-grid')].map((t) => t.textContent);
    expect(grid.slice(0, 4)).toEqual(['A', 'B', 'C', 'D']);
    expect(grid).toContain('1');
  });

  it('adds strips as the page grows, keeping the ones it has', async () => {
    const { container } = render(<ContourPaper name="/scores" />);
    await drawn(container);
    vi.mocked(contours).mockClear();
    const firstTile = container.querySelector('svg.contour-tile');
    const firstLines = linesOf(container);

    vi.useFakeTimers();
    size = { width: 400, height: 2500 };
    act(() => resized!());
    await act(async () => vi.advanceTimersByTimeAsync(200));

    const tiles = container.querySelectorAll('svg.contour-tile');
    expect(tiles).toHaveLength(3);
    expect(tiles[0]).toBe(firstTile);
    expect([...tiles].map((t) => t.getAttribute('style'))).toEqual([
      'top: 0px;',
      'top: 1024px;',
      'top: 2048px;',
    ]);
    expect(linesOf(container).slice(0, firstLines.length)).toEqual(firstLines);
    // Only the two new strips were built.
    expect(contours).toHaveBeenCalledTimes(2);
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

  it('builds again only when the width changes or the page grows past what is built', async () => {
    // Content beside it: a build measures it for the margins, so builds can be counted.
    const measure = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect');
    const { container } = render(
      <>
        <ContourPaper name="/scores" />
        <main />
      </>,
    );
    await drawn(container);
    const builds = () => measure.mock.calls.length;
    const first = builds();

    vi.useFakeTimers();
    // Taller, but within the step built: nothing to do.
    size = { width: 400, height: 900 };
    act(() => resized!());
    await act(async () => vi.advanceTimersByTimeAsync(200));
    expect(container.querySelector('.contour-marks')).toHaveAttribute('height', '1024');
    expect(builds()).toBe(first);

    // Shorter: the paper is clipped, not built again.
    size = { width: 400, height: 200 };
    act(() => resized!());
    await act(async () => vi.advanceTimersByTimeAsync(200));
    expect(container.querySelector('.contour-marks')).toHaveAttribute('height', '1024');
    expect(builds()).toBe(first);

    // Past what is built: debounced, then built a step taller.
    size = { width: 400, height: 1500 };
    act(() => resized!());
    expect(container.querySelector('.contour-marks')).toHaveAttribute('height', '1024');
    await act(async () => vi.advanceTimersByTimeAsync(200));
    expect(container.querySelector('.contour-marks')).toHaveAttribute('height', '2048');

    // A new width.
    size = { width: 600, height: 1500 };
    act(() => resized!());
    await act(async () => vi.advanceTimersByTimeAsync(200));
    expect(container.querySelector('.contour-marks')).toHaveAttribute('width', '600');
  });

  it('keeps drawing in when it is built again while drawing in, and not after', async () => {
    saveMotionChoice('on');
    let now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const { container } = render(<ContourPaper name="/scores" />);
    expect(await drawn(container)).toHaveClass('contour-paper-draw');

    // Only the debounce: performance.now stays the mock above.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    // The page's data came in and it grew, while the lines still draw in.
    now += 500;
    size = { width: 400, height: 1500 };
    act(() => resized!());
    await act(async () => vi.advanceTimersByTimeAsync(200));
    expect(container.querySelector('.contour-marks')).toHaveAttribute('height', '2048');
    expect(container.querySelector('.contour-paper')).toHaveClass('contour-paper-draw');

    // A resize long after: drawn at once, not again.
    now += 5000;
    size = { width: 500, height: 1500 };
    act(() => resized!());
    await act(async () => vi.advanceTimersByTimeAsync(200));
    expect(container.querySelector('.contour-marks')).toHaveAttribute('width', '500');
    expect(container.querySelector('.contour-paper')).not.toHaveClass('contour-paper-draw');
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
    expect(container.querySelector('.contour-paper')).toHaveClass('contour-paper-draw');
  });
});
