import { asSentence, formatPeople, inWords, localTime } from './words';

it.each([
  [1_416_000_000, '1.4 billion'],
  [212_600_000, '213 million'],
  [55_751_717, '55.8 million'],
  [999_900, '1 million'],
  [415_306, '415,000'],
  [11_732, '11,700'],
  [1000, '1,000'],
])('writes %i people as %s', (people, words) => {
  expect(formatPeople(people)).toBe(words);
});

it('joins words, and ends a sentence once', () => {
  expect(inWords(['a'])).toBe('a');
  expect(inWords(['a', 'b', 'c'])).toBe('a, b and c');
  expect(asSentence('Done')).toBe('Done.');
  expect(asSentence('Done.')).toBe('Done.');
});

it('tells the time elsewhere and how far it is away', () => {
  const now = new Date('2026-12-26T23:10:00Z');
  const here = -now.getTimezoneOffset() / 60;
  const nepal = localTime('Asia/Kathmandu', now);
  expect(nepal.text).toBe('4:55');
  // The tests' own zone may be any whole hour behind it.
  if (here === 0) expect(nepal.difference).toBe('5¾ hours ahead of you');
  expect(localTime(Intl.DateTimeFormat().resolvedOptions().timeZone, now).difference).toBe(
    'the same as where you are',
  );
});
