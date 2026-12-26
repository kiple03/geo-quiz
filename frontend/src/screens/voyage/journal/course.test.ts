import type { VoyageDay } from '../../../data/voyage';
import { courseTo, courses } from './course';
import { weeksOf } from './layout';

const weeks = weeksOf({ start: '2027-01-01', length: 197 });

const box = (size: number) => [
  [-0.5, -size],
  [0.5, -size],
  [0.5, size],
  [-0.5, size],
];
const day = (kind: 'stamp' | 'missed' | 'dayOff', width = 40) =>
  ({
    missed: kind !== 'stamp',
    dayOff: kind === 'dayOff',
    stamp: kind === 'stamp' ? { url: '', width, outline: box(0.4) } : null,
  }) as VoyageDay;
const week = (...others: [number, 'missed' | 'dayOff'][]) =>
  Array.from({ length: 7 }, (_, i) => day(others.find(([at]) => at === i)?.[1] ?? 'stamp'));

const points = (path: string) =>
  path
    .slice(1)
    .split(/[ML]/)
    .map((point) => point.split(' ').map(Number));
const lengthOf = (path: string) =>
  points(path).reduce((sum, [x, y], i, all) => {
    const [px, py] = all[Math.max(0, i - 1)];
    return sum + Math.hypot(x - px, y - py);
  }, 0);

describe('the red line in the journal', () => {
  it('leads to every day from the one before, and in from the edge of the page', () => {
    expect(courses(week(), weeks, 0)).toHaveLength(7);
    expect(points(courseTo(week(), weeks, 0, 0)!)[0][0]).toBeLessThan(0);
  });

  it('ends at the edge of the stamps, whatever their size', () => {
    const small = week();
    small[1] = day('stamp', 24);
    expect(lengthOf(courseTo(small, weeks, 1, 0)!)).toBeGreaterThan(
      lengthOf(courseTo(week(), weeks, 1, 0)!),
    );
    // Never over a stamp: the third lies round (150, 355), 240 wide.
    for (const path of courses(week(), weeks, 0)) {
      for (const [x, y] of points(path)) {
        expect(Math.abs(x - 150) < 100 && Math.abs(y - 355) < 80).toBe(false);
      }
    }
  });

  it('goes on to the next page once the day there is travelled', () => {
    expect(courses([...week(), day('stamp')], weeks, 0)).toHaveLength(8);
    expect(courseTo(week(), weeks, 7, 1)).not.toBeNull();
  });

  it('does not lead to or from a missed day', () => {
    const days = week([4, 'missed']);
    expect(courseTo(days, weeks, 4, 0)).toBeNull();
    expect(courseTo(days, weeks, 5, 0)).toBeNull();
    expect(courseTo(days, weeks, 6, 0)).not.toBeNull();
  });

  it('goes past a day off, also to the day to come and to another page', () => {
    for (const off of [0, 1, 2, 3, 4, 5]) {
      const days = [...week(), ...week([off, 'dayOff'])];
      expect(courseTo(days, weeks, 7 + off, 1)).toBeNull();
      expect(courseTo(days, weeks, 7 + off + 1, 1)).not.toBeNull();
    }
    const last = week([6, 'dayOff']);
    expect(courseTo(last, weeks, 7, 0)).not.toBeNull();
    expect(courseTo(last, weeks, 7, 1)).not.toBeNull();
    // Not from a storm before it.
    expect(courseTo(week([4, 'missed'], [5, 'dayOff']), weeks, 6, 0)).toBeNull();
  });

  it('leaves a short page at the end of a month from its last stamp', () => {
    const january = Array.from({ length: 31 }, () => day('stamp'));
    expect(courses(january, weeks, 4)).toHaveLength(3);
    const onward = courses([...january, day('stamp')], weeks, 4);
    expect(onward).toHaveLength(4);
    expect(points(onward[3]).at(-1)![0]).toBeGreaterThan(600);
    expect(courseTo(january, weeks, 31, 5)).not.toBeNull();
    // The last day of the month was a day off.
    const off = [...january.slice(0, -1), day('dayOff')];
    expect(points(courseTo(off, weeks, 31, 4)!).at(-1)![0]).toBeGreaterThan(600);
  });
});
