import { bendsOf, type Segment } from './bends';

const bent = (...segments: Segment[]) => bendsOf(segments).map((bend) => bend !== undefined);

describe('the lines of Overland that would lie on top of each other', () => {
  it('leaves lines that go different ways, or on from each other, straight', () => {
    expect(
      bent(
        [
          [0, 0],
          [10, 0],
        ],
        [
          [10, 0],
          [20, 0],
        ],
        [
          [10, 0],
          [10, 10],
        ],
        [
          [0, 5],
          [10, 5],
        ],
      ),
    ).toEqual([false, false, false, false]);
  });

  it('bends the later one, away from the other', () => {
    // Down again past the stop it came from.
    const up: Segment = [
      [0, 0],
      [10, 1],
    ];
    const back: Segment = [
      [10, 1],
      [-20, 0],
    ];
    const [first, second] = bendsOf([up, back]);
    expect(first).toBeUndefined();
    // The first is above the second's straight line (y goes down), so the second goes down.
    expect(second![1]).toBeGreaterThan(5);
  });

  it('bends one that is the same line the other way', () => {
    const line: Segment = [
      [0, 0],
      [10, 0],
    ];
    expect(bent(line, [line[1], line[0]])).toEqual([false, true]);
  });

  it('keeps two lines apart that both lie on the same earlier one', () => {
    const line: Segment = [
      [0, 0],
      [10, 0],
    ];
    const [, second, third] = bendsOf([line, line, line]);
    // On its two sides.
    expect(second![1] * third![1]).toBeLessThan(0);
  });
});
