import type { VoyageDay } from '../../../data/voyage';
import { daysOn, heapOf, monthsOf, stampedOn, weekLabel, weekOf, weeksOf } from './layout';

const voyage = { start: '2027-01-01', length: 197 };

describe('the journal’s layout', () => {
  it('needs only the stamps that lie on the open pages', () => {
    const days = Array.from({ length: 40 }, (_, i) => ({
      name: `${i}`,
      missed: i < 10 || i > 30,
    })) as VoyageDay[];
    const named = (some: VoyageDay[]) => some.map(({ name }) => Number(name));
    const [january, february, march] = monthsOf(voyage);
    expect(named(heapOf(days, january).heap)).toEqual([10, 20, 30]);
    // None of the player's own in February: all in grey.
    expect(heapOf(days, february).missed).toBe(true);
    expect(named(heapOf(days, february).heap)).toEqual([31, 35, 39]);
    expect(heapOf(days, march)).toEqual({ missed: false, heap: [] });

    const content = { voyage, days };
    expect(named(stampedOn(content, 'months'))).toEqual([10, 20, 30, 31, 35, 39]);
    expect(named(stampedOn(content, 1))).toEqual([7, 8, 9, 10, 11, 12, 13]);
    expect(named(stampedOn(content, 6))).toEqual([38, 39]);
  });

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

  it('begins every month on a new spread', () => {
    const weeks = weeksOf(voyage);
    const [, february] = monthsOf(voyage);
    expect(weeks.slice(3, 6)).toEqual([
      { from: 21, to: 28, month: 'January' },
      { from: 28, to: 31, month: 'January' },
      { from: 31, to: 38, month: 'February' },
    ]);
    expect(weekOf(weeks, february.from)).toBe(5);
    expect(weekLabel(voyage.start, weeks[4])).toBe('29–31 Jan 2027');
    expect(weeks.at(-1)!.to).toBe(197);
  });

  it('puts four days on the upper page and three on the lower', () => {
    const weeks = weeksOf(voyage);
    expect(daysOn(weeks[1], 'top', 100)).toEqual([7, 8, 9, 10]);
    expect(daysOn(weeks[1], 'low', 100)).toEqual([11, 12, 13]);
    expect(daysOn(weeks[1], 'low', 12)).toEqual([11]);
    expect(daysOn(weeks[4], 'top', 100)).toEqual([28, 29, 30]);
    expect(daysOn(weeks[4], 'low', 100)).toEqual([]);
  });
});
