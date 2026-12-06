import { render, waitFor } from '@testing-library/react';
import Highlighter from './Highlighter';

/** jsdom lays nothing out: give the box and the row a size. */
function laidOut(element: HTMLElement, top: number, width: number, height: number) {
  element.getBoundingClientRect = () => DOMRect.fromRect({ x: 0, y: top, width, height });
}

describe('Highlighter', () => {
  it("draws a stroke across the box at the row's middle, as wide as the row is high", async () => {
    const box = document.createElement('div');
    const row = document.createElement('div');
    box.append(row);
    document.body.append(box);
    laidOut(box, 100, 400, 300);
    laidOut(row, 180, 400, 40);

    const { container } = render(<Highlighter row={row} />, { container: box });

    const svg = container.querySelector('svg.highlighter')!;
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    // Rough.js loads in its own chunk, then draws.
    await waitFor(() => expect(svg.querySelectorAll('path').length).toBeGreaterThan(0));
    expect(svg).toHaveAttribute('width', '400');
    const path = svg.querySelector('path')!;
    expect(path).toHaveAttribute('pathLength', '1');
    // About three quarters of the row's height (40px).
    expect(Number(path.getAttribute('stroke-width'))).toBeCloseTo(29.6, 0);
    // Starts left of the box, at the row's middle (180 - 100 + 20 = 100), give or take
    // the hand's wobble.
    const [x, y] = /^M(-?[\d.]+) (-?[\d.]+)/.exec(path.getAttribute('d')!)!.slice(1).map(Number);
    expect(x).toBeLessThan(10);
    expect(Math.abs(y - 100)).toBeLessThan(15);
    box.remove();
  });

  it('draws nothing while nothing is laid out', async () => {
    const box = document.createElement('div');
    const row = document.createElement('div');
    box.append(row);
    document.body.append(box);

    const { container } = render(<Highlighter row={row} />, { container: box });
    // Give the generator time to load: still nothing to draw.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(container.querySelector('svg.highlighter path')).toBeNull();
    box.remove();
  });
});
