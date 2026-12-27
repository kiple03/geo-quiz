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

  it('comes to its place on the calm sea as the storm leaves it', () => {
    const down = (share: number) =>
      Number(/translateY\((.+)%\)/.exec(String(onWaves(300, 0.2, share).transform))![1]);
    expect(down(1)).toBeGreaterThan(0);
    expect(down(0.5)).toBeCloseTo(down(1) / 2);
    expect(onWaves(300, 0.2, 0)).toEqual({ transform: 'translateY(0%) rotate(0rad)' });
  });
});
