import { planDive, sunk } from './divePlan';

describe('a dive', () => {
  const dive = planDive(2470);

  it('sails, dives, goes along the reef and comes up again', () => {
    expect(dive.seconds).toBeCloseTo(9.377, 1);
    expect(dive.under(1)).toBe(0);
    expect(dive.under(3.41)).toBeCloseTo(1);
    expect(dive.under(5.5)).toBeCloseTo(1);
    expect(dive.under(dive.seconds - 1.2)).toBeCloseTo(0);
  });

  it('comes to the other pier without a jump, fastest under water', () => {
    expect(dive.share(-1)).toBe(0);
    expect(dive.share(dive.seconds + 1)).toBe(1);
    const speedAt = (t: number) => ((dive.share(t + 0.01) - dive.share(t)) * 2470) / 0.01;
    expect(speedAt(0)).toBeLessThan(10);
    expect(speedAt(2)).toBeCloseTo(170, 0);
    expect(speedAt(5)).toBeCloseTo(610, 0);
    expect(speedAt(dive.seconds - 0.05)).toBeLessThan(10);
  });
});

it('has the view above the sea before a dive, and at the reef after it', () => {
  expect(sunk(0)).toEqual({ view: 0, submarine: 0, water: 144 });
  expect(sunk(1)).toEqual({ view: 706, submarine: 482, water: 0 });
});
