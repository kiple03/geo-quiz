import { formatDuration } from './format';

describe('formatDuration', () => {
  it('shows seconds, then minutes and seconds, then hours and minutes', () => {
    expect(formatDuration(42_400)).toBe('42 s');
    expect(formatDuration(185_000)).toBe('3 min 05 s');
    expect(formatDuration(7_800_000)).toBe('2 h 10 min');
    expect(formatDuration(-5)).toBe('0 s');
  });

  it('shows tenths of a second under an hour when asked', () => {
    expect(formatDuration(23_415, { tenths: true })).toBe('23.4 s');
    expect(formatDuration(5_000, { tenths: true })).toBe('5.0 s');
    // Rounds up to a whole minute: shown as minutes, not "60.0 s".
    expect(formatDuration(59_960, { tenths: true })).toBe('1 min 00.0 s');
    expect(formatDuration(65_240, { tenths: true })).toBe('1 min 05.2 s');
    expect(formatDuration(75_000, { tenths: true })).toBe('1 min 15.0 s');
    expect(formatDuration(7_800_000, { tenths: true })).toBe('2 h 10 min');
  });
});
