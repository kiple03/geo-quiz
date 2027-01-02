import { DAYS } from '../../../data/voyageTrial/trialVoyage';
import { lanternMood } from './mood';

const seen = DAYS.map((day) => ({ ...day, missed: true }));
const missed = seen.map((day) => ({ ...day, storm: true }));

describe('the lantern for the days in a row (ADR 0088)', () => {
  it('burns low until today’s round is finished', () => {
    expect(lanternMood({ streak: 2, days: [...DAYS] }, false)).toBe('low');
    expect(lanternMood({ streak: 2, days: [...DAYS] }, true)).toBe('lit');
    expect(lanternMood({ streak: 0, days: [] }, true)).toBe('lit');
  });

  it('is out without days in a row, and smokes while the storms weren’t seen', () => {
    expect(lanternMood({ streak: 0, days: [] }, false)).toBe('out');
    expect(lanternMood({ streak: 0, days: seen }, false)).toBe('out');
    expect(lanternMood({ streak: 0, days: missed }, false)).toBe('smoking');
  });

  it('keeps burning past a missed day that a day off saved', () => {
    expect(lanternMood({ streak: 5, days: missed }, false)).toBe('low');
  });
});
