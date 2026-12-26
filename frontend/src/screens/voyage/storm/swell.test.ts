import { onWaves, roundOf } from './swell';

describe('the boat on the storm’s waves', () => {
  it('ends a round as it began, so it goes on without a jump', () => {
    const round = roundOf(2220);
    expect(round.at(-1)).toEqual(round[0]);
  });

  it('lies as high as the wave that has come to it', () => {
    // Half a round later the same wave is half a picture further left.
    expect(onWaves(300, 0.5)).toEqual(onWaves(1500, 0));
  });
});
