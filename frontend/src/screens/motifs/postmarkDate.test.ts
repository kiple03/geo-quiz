import { postmarkDate } from './postmarkDate';

describe('postmarkDate', () => {
  it('writes the day, the month in Roman numerals and the year in two digits', () => {
    expect(postmarkDate(new Date(2026, 11, 6))).toBe('6 XII 26');
    expect(postmarkDate(new Date(2027, 0, 31))).toBe('31 I 27');
  });
});
