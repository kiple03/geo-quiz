import { formatBehind, formatClock, isoDuration, listSome, ordinal } from './format';

describe('formatBehind', () => {
  it('matches the times shown: each is rounded to tenths first', () => {
    // 23.4 s and 24.9 s are shown, so 1.5 s behind (not 1.4 s from the raw times).
    expect(formatBehind(24_860, 23_415)).toBe('+1.5 s');
    expect(formatBehind(23_449, 23_415)).toBe('+0.0 s');
    expect(formatBehind(95_000, 23_400)).toBe('+1:11.6');
  });
});

describe('formatClock', () => {
  it('shows minutes and seconds, then hours, minutes and seconds', () => {
    expect(formatClock(42_400)).toBe('0:42');
    expect(formatClock(185_000)).toBe('3:05');
    expect(formatClock(7_800_000)).toBe('2:10:00');
    expect(formatClock(-5)).toBe('0:00');
  });

  it('shows tenths when asked, rounded like the ranking', () => {
    expect(formatClock(23_415, { tenths: true })).toBe('0:23.4');
    expect(formatClock(59_960, { tenths: true })).toBe('1:00.0');
    expect(formatClock(65_240, { tenths: true })).toBe('1:05.2');
    expect(formatClock(3_725_100, { tenths: true })).toBe('1:02:05.1');
  });

  it('gives the same time as an ISO duration', () => {
    expect(isoDuration(42_400)).toBe('PT42S');
    expect(isoDuration(65_240, { tenths: true })).toBe('PT65.2S');
  });
});

describe('ordinal', () => {
  it('gives a place its English ending', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map(ordinal)).toEqual([
      '1st',
      '2nd',
      '3rd',
      '4th',
      '11th',
      '12th',
      '13th',
      '21st',
      '22nd',
      '23rd',
      '101st',
      '111th',
    ]);
  });
});

describe('listSome', () => {
  it('names a few, then how many more', () => {
    expect(listSome([])).toBe('');
    expect(listSome(['Guam'])).toBe('Guam');
    expect(listSome(['Guam', 'Niue'])).toBe('Guam and Niue');
    expect(listSome(['A', 'B', 'C', 'D'])).toBe('A, B, C and D');
    expect(listSome(['A', 'B', 'C', 'D', 'E'])).toBe('A, B, C and 2 more');
  });
});
