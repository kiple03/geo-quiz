import {
  nearestBounds,
  nearestX,
  needsSecondCopy,
  shiftToFirstCopy,
  shiftTowards,
  unionBounds,
} from './wrap';

describe('nearest copies', () => {
  it('goes the short way round', () => {
    expect(nearestX(10, 990)).toBe(1010);
    expect(nearestX(990, 10)).toBe(-10);
    expect(nearestX(400, 500)).toBe(400);
    expect(nearestX(10, 3990)).toBe(4010);
  });

  it('joins bounds on both sides of the cut', () => {
    expect(
      nearestBounds(
        [
          [0, 5],
          [20, 10],
        ],
        990,
      ),
    ).toEqual([
      [1000, 5],
      [1020, 10],
    ]);
    expect(
      unionBounds([
        [
          [980, 0],
          [990, 10],
        ],
        [
          [10, 5],
          [20, 20],
        ],
      ]),
    ).toEqual([
      [980, 0],
      [1020, 20],
    ]);
    expect(unionBounds([])).toBeNull();
  });
});

describe('views', () => {
  it('brings any view back to the first two copies', () => {
    for (const k of [1, 1.6, 8, 64]) {
      for (let from = -3500; from < 3500; from += 37) {
        const view = { x: -from * k, y: 0, k };
        const x = view.x + shiftToFirstCopy(view, 0, 1000);
        const left = -x / k;
        expect(left).toBeGreaterThanOrEqual(-1e-6);
        expect(left + 1000 / k).toBeLessThanOrEqual(2000 + 1e-6);
        // Whole worlds: the same picture.
        expect(((x - view.x) / k / 1000) % 1).toBeCloseTo(0, 6);
      }
    }
  });

  it('keeps the whole world on the first copy', () => {
    expect(shiftToFirstCopy({ x: 0, y: 0, k: 1 }, 0, 1000)).toBeCloseTo(0);
    expect(shiftToFirstCopy({ x: 1e-10, y: 0, k: 1 }, 0, 1000)).toBeCloseTo(0);
  });

  it('needs the second copy only where the view reaches it', () => {
    expect(needsSecondCopy({ x: -1000, y: 0, k: 2 }, 600)).toBe(false);
    expect(needsSecondCopy({ x: -1000, y: 0, k: 2 }, 1001)).toBe(true);
  });

  it('moves a view to the copy nearest another', () => {
    // At zoom 2, showing 0–500; the other shows 900–1400.
    const home = { x: 0, y: 0, k: 2 };
    expect(shiftTowards(home, { x: -1800, y: 0, k: 2 }, 500)).toBe(-2000);
    expect(shiftTowards(home, home, 500)).toBeCloseTo(0);
  });
});
