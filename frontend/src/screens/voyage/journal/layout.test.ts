import type { VoyageDay } from '../../../data/voyage';
import { daysOn, firstWeek, lineTo, monthOfWeek, monthsOf, weekLabel } from './layout';

const voyage = { start: '2027-01-01', length: 197 };

describe('the journal’s layout', () => {
  it('has the months of the voyage', () => {
    const months = monthsOf(voyage);
    expect(months.map(({ name }) => name)).toEqual([
      'January',
      'February',
      'March',
      'April',
      'May',
      'June',
      'July',
    ]);
    expect(months[1]).toMatchObject({ from: 31, to: 59 });
    expect(months[6].to).toBe(197);
  });

  it('opens a month on the first week with a day of it', () => {
    const [january, february] = monthsOf(voyage);
    expect(firstWeek(january)).toBe(0);
    // 29 Jan to 4 Feb.
    expect(firstWeek(february)).toBe(4);
    expect(weekLabel(voyage.start, 4)).toBe('29 Jan–4 Feb 2027');
    expect(monthOfWeek([january, february], 5)).toBe(february);
  });

  it('puts four days on the upper page and three on the lower', () => {
    expect(daysOn(1, 'top', 100)).toEqual([7, 8, 9, 10]);
    expect(daysOn(1, 'low', 100)).toEqual([11, 12, 13]);
    expect(daysOn(1, 'low', 12)).toEqual([11]);
  });

  it('draws no line to or from a missed day', () => {
    const days = (missed: number[]) =>
      Array.from({ length: 7 }, (_, i) => ({ missed: missed.includes(i) }) as VoyageDay);
    expect(lineTo(days([]), 6, 'low')).toBeDefined();
    expect(lineTo(days([5]), 6, 'low')).toBeUndefined();
    expect(lineTo(days([6]), 6, 'low')).toBeUndefined();
  });

  it('draws the line past a day off, also to the day to come', () => {
    const days = [0, 1, 2, 3, 4, 5].map((i) => ({ missed: i === 5, dayOff: i === 5 }) as VoyageDay);
    expect(lineTo(days, 5, 'low')).toBeUndefined();
    expect(lineTo(days, 6, 'low')).toBeDefined();
    // Not from a storm before it.
    days[4] = { ...days[4], missed: true };
    expect(lineTo(days, 6, 'low')).toBeUndefined();
  });
});
