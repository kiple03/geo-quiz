import { curve, pageShape, printedAt } from './bookPage';

describe('the curved pages of the book', () => {
  it('lie flat at the outer edge, rise, and go down into the fold', () => {
    expect(curve(0)).toBeCloseTo(0);
    expect(curve(0.5)).toBeLessThan(0);
    expect(curve(1)).toBeCloseTo(19);
  });

  it('meet at the fold', () => {
    const at = (side: 'left' | 'right', x: string) =>
      pageShape(side)
        .slice('polygon('.length, -1)
        .split(', ')
        .filter((point) => point.startsWith(`${x} `))
        .map((point) => point.slice(x.length));
    expect(at('left', '100%')).toHaveLength(2);
    expect(at('left', '100%')).toEqual(at('right', '0%'));
  });

  it('print a letter by the fold lower and slanted up, away from it nearly straight', () => {
    const [near, far] = [printedAt(20, 70, 440), printedAt(350, 70, 440)];
    expect(near.shift).toBeGreaterThan(far.shift);
    expect(near.slant).toBeLessThan(-0.05);
    expect(Math.abs(far.slant)).toBeLessThan(0.05);
  });
});
