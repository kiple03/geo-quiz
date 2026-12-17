import { longName } from './longName';

describe('longName', () => {
  it('marks only the names that need a smaller size to stay on one line', () => {
    expect(longName('Saint Vincent and the Grenadines')).toBe(true);
    expect(longName('Central African Republic')).toBe(true);
    // Undefined, so there is no attribute at all.
    expect(longName('Bosnia and Herzegovina')).toBeUndefined();
    expect(longName('Norway')).toBeUndefined();
  });
});
