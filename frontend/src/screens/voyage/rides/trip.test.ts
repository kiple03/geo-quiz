import type { Dock, Stretch } from '../../../data/voyage';
import { CREW, SEA } from './rides';
import { ashoreAt, lastPart, planTrip } from './trip';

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
    expect(trip.length).toBeGreaterThan(8);
    expect(trip.length).toBeLessThan(17);
  });

  it('never makes anyone jump, or walk on air or water', () => {
    for (const i of CREW) {
      let before = trip.person(i, 0);
      for (let t = 0.02; t <= trip.length; t += 0.02) {
        const now = trip.person(i, t);
        expect(Math.abs(now.x - before.x), `${i} at ${t}`).toBeLessThan(14);
        expect(Math.abs(now.y - before.y), `${i} at ${t}`).toBeLessThan(6);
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

describe('the last part of a trip, for a player who was not there yesterday', () => {
  it('begins at sea when the ride there is long', () => {
    const way = lastPart([
      { ride: null, from: 12_470, to: 12_470 },
      { ride: 'boat', from: 13_804, to: 14_990, aboard: 13_664 },
    ]);
    expect(way).toEqual([{ ride: 'boat', from: 13_890, to: 14_990, aboard: 13_664 }]);
  });

  it('begins on foot between two rides', () => {
    const way = lastPart([
      { ride: 'sledge', from: 430, to: 590 },
      { ride: 'boat', from: 2000, to: 2600, aboard: 1860 },
    ]);
    expect(way[0]).toEqual({ ride: null, from: 1500, to: 1500 });
    expect(way[1].ride).toBe('boat');
  });

  it('is all of a short trip', () => {
    const way: Stretch[] = [{ ride: 'camels', from: 400, to: 900 }];
    expect(lastPart(way)).toEqual(way);
  });
});

it('knows when the crew leaves the boat it set off on', () => {
  const [, way, docks] = trips.find(([name]) => name === 'boat to camels')!;
  const trip = planTrip(way, docks);
  const share = ashoreAt(way[0], trip);
  expect(share).toBeGreaterThan(0.3);
  expect(share).toBeLessThan(0.8);
  expect(CREW.map((p) => trip.person(p, (share - 0.02) * trip.length).on)).toEqual([0, 0, 0]);
  expect(CREW.map((p) => trip.person(p, share * trip.length).on)).toContain(null);

  // Only at sea to the end, or never on a boat.
  expect(ashoreAt(way[0], planTrip(way.slice(0, 1), []))).toBe(1);
  expect(ashoreAt(way[1], planTrip(way.slice(1), []))).toBe(1);
});
