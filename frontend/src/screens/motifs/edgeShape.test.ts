import { contours } from 'd3-contour';
import { COLUMNS, ROWS, edgeField, edgeShape } from './edgeShape';

describe('edgeShape', () => {
  it('has charted land on the left that runs out before the right edge', () => {
    const values = edgeField();
    const column = (x: number) => Array.from({ length: ROWS }, (_, y) => values[y * COLUMNS + x]);
    // Some land (at or above the coast, 0.35) on the left; none in the last columns.
    expect(Math.max(...column(10))).toBeGreaterThan(0.35);
    for (let x = COLUMNS - 10; x < COLUMNS; x++) expect(Math.max(...column(x))).toBeLessThan(0.35);
  });

  it('is the same land every time', () => {
    expect(edgeShape(contours)).toEqual(edgeShape(contours));
  });

  it('draws a coast and contour lines, each with a length to ink in', () => {
    const { coast, levels } = edgeShape(contours);
    expect(coast.d).toMatch(/^M/);
    expect(coast.longest).toBeGreaterThan(0);
    expect(levels).toHaveLength(3);
  });
});
