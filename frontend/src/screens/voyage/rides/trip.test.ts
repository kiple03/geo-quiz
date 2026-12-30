import type { Dock, Stretch } from '../../../data/voyage';
import { CREW, SEA } from './rides';
import { atShore, awaited, lastPart, planTrip } from './trip';

const dock: Dock = { from: 790, to: 1278, shore: 'left' };
const trips: [string, Stretch[], Dock[]][] = [
  [
    'sledge to boat',
    [
      { ride: 'sledge', from: 430, to: 590 },
      { ride: 'boat', from: 1394, to: 2600, aboard: 1254 },
    ],
    [dock],
  ],
  [
    'boat to camels',
    [
      { ride: 'boat', from: 2600, to: 4162, ashore: 4306 },
      { ride: 'camels', from: 4960, to: 5420 },
    ],
    [{ from: 4286, to: 4774, shore: 'right' }],
  ],
  [
    'car to horses',
    [
      { ride: 'car', from: 7500, to: 8900 },
      { ride: 'horses', from: 9290, to: 9760 },
    ],
    [],
  ],
  [
    'horses to walking',
    [
      { ride: 'horses', from: 9760, to: 10_560 },
      { ride: null, from: 12_470, to: 12_470 },
    ],
    [],
  ],
  [
    'walking to boat',
    [
      { ride: null, from: 400, to: 400 },
      { ride: 'boat', from: 1394, to: 2600, aboard: 1254 },
    ],
    [dock],
  ],
];

describe.each(trips)('the trip %s', (_, way, docks) => {
  const trip = planTrip(way, docks);
  const last = way.length - 1;

  it('begins on the first ride and ends on the last', () => {
    for (const i of CREW) {
      expect(trip.person(i, 0).on).toBe(way[0].ride && 0);
      expect(trip.person(i, trip.length).on).toBe(way[last].ride && last);
    }
    expect(trip.rideAt(last, trip.length)).toBe(way[last].to);
    expect(trip.length).toBeGreaterThan(6);
    expect(trip.length).toBeLessThan(17);
  });

  it('never makes anyone jump, or walk on air or water', () => {
    for (const i of CREW) {
      let before = trip.person(i, 0);
      for (let t = 0.02; t <= trip.length; t += 0.02) {
        const now = trip.person(i, t);
        expect(Math.abs(now.x - before.x), `${i} at ${t}`).toBeLessThan(14);
        expect(Math.abs(now.y - before.y), `${i} at ${t}`).toBeLessThan(9);
        if (now.on === null && now.step !== null && docks[0]) {
          const { shore, from, to } = docks[0];
          if (shore === 'left') expect(now.x).toBeLessThan(to);
          else expect(now.x).toBeGreaterThan(from);
        }
        expect(now.y).toBeLessThan(SEA);
        before = now;
      }
    }
  });
});

it.each([20, 60, 160, 400, 900])('goes steadily on, also a short way of %i px', (px) => {
  const ways: Stretch[][] = [
    ...(['boat', 'sledge', 'camels', 'car', 'horses'] as const).map((ride) => [
      { ride, from: 0, to: px },
    ]),
    [
      { ride: null, from: 0, to: 0 },
      { ride: null, from: px, to: px },
    ],
  ];
  for (const way of ways) {
    const trip = planTrip(way, []);
    let before = trip.person(1, 0).x;
    for (let t = 0; t <= trip.length; t += 0.02) {
      const { x } = trip.person(1, t);
      expect(x - before, `${way[0].ride} at ${t}`).toBeGreaterThanOrEqual(0);
      expect(x - before, `${way[0].ride} at ${t}`).toBeLessThan(12);
      before = x;
    }
  }
});

describe('the last part of a trip, for a player who was not there yesterday', () => {
  const sail: Stretch[] = [
    { ride: null, from: 12_470, to: 12_470 },
    { ride: 'boat', from: 13_804, to: 14_990, aboard: 13_664 },
  ];

  it('begins where the view rests, so that nothing rushes past', () => {
    expect(lastPart(sail, 13_100)).toEqual([{ ride: null, from: 13_100, to: 13_100 }, sail[1]]);
    const ride: Stretch[] = [{ ride: 'camels', from: 400, to: 4900 }];
    expect(lastPart(ride, 1900)).toEqual([{ ride: 'camels', from: 1900, to: 4900 }]);
  });

  it('is never shorter than a short ride', () => {
    expect(lastPart(sail, 14_900)).toEqual([{ ...sail[1], from: 13_890 }]);
  });

  it('is all of a short trip', () => {
    const way: Stretch[] = [{ ride: 'camels', from: 400, to: 900 }];
    expect(lastPart(way, 600)).toEqual(way);
  });
});

it('knows when the crew comes to the first dock', () => {
  const share = (name: string) => {
    const [, way, docks] = trips.find(([title]) => title === name)!;
    const trip = planTrip(way, docks);
    const at = atShore(way, trip);
    const onAt = (t: number) => CREW.map((p) => trip.person(p, t * trip.length).on);
    return { at, before: onAt(at - 0.02), then: onAt(at) };
  };
  for (const name of ['boat to camels', 'sledge to boat']) {
    const { at, before, then } = share(name);
    expect(at).toBeGreaterThan(0);
    expect(at).toBeLessThan(0.8);
    expect(before).toEqual([0, 0, 0]);
    expect(then).toContain(null);
  }
  const onFoot = share('walking to boat');
  expect(onFoot.at).toBeGreaterThan(0);
  expect(onFoot.before).toEqual([null, null, null]);
  expect(onFoot.then).toContain(1);

  // On land all the way, or at sea to the end.
  expect(share('car to horses').at).toBe(1);
  const atSea: Stretch[] = [{ ride: 'boat', from: 0, to: 900 }];
  expect(atShore(atSea, planTrip(atSea, []))).toBe(1);
});

it('lets the view wait for the crew, and go along without a jolt or a way back', () => {
  for (const ahead of [2, 40, 400]) {
    let last = awaited(-ahead, ahead);
    expect(last).toBe(0);
    for (let far = -ahead + 1; far <= 300; far++) {
      const now = awaited(far, ahead);
      expect(now - last).toBeGreaterThanOrEqual(0);
      expect(now - last).toBeLessThanOrEqual(1.0001);
      last = now;
    }
    expect(last).toBe(300);
  }
});
