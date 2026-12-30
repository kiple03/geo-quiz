import type { Craft, Dock, Stretch } from '../../../data/voyage';
import { CREW, LAND, RIDES, SEA, SNOW } from './rides';
import { clearBy, lastPart, planTrip } from './trip';

const balloon: Craft = { kind: 'balloon', url: 'balloon.webp', crewUrl: 'crew.webp' };
const train: Craft = { ...balloon, kind: 'train' };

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
    const way = lastPart(
      {
        way: [
          { ride: null, from: 12_470, to: 12_470 },
          { ride: 'boat', from: 13_804, to: 14_990, aboard: 13_664 },
        ],
      },
      13_000,
    );
    expect(way).toEqual([{ ride: 'boat', from: 13_890, to: 14_990, aboard: 13_664 }]);
  });

  it('begins on foot between two rides', () => {
    const way = lastPart(
      {
        way: [
          { ride: 'sledge', from: 430, to: 590 },
          { ride: 'boat', from: 2000, to: 2600, aboard: 1860 },
        ],
      },
      900,
    );
    expect(way[0]).toEqual({ ride: null, from: 1500, to: 1500 });
    expect(way[1].ride).toBe('boat');
  });

  it('is all of a short trip', () => {
    const way: Stretch[] = [{ ride: 'camels', from: 400, to: 900 }];
    expect(lastPart({ way }, 600)).toEqual(way);
  });
});

it('knows when the crew comes to the first dock', () => {
  const share = (name: string) => {
    const [, way, docks] = trips.find(([title]) => title === name)!;
    const trip = planTrip(way, docks);
    const at = clearBy(way, trip);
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
  expect(clearBy(atSea, planTrip(atSea, []))).toBe(1);
});

describe('a balloon or a train', () => {
  const flight: Stretch[] = [
    { ride: 'horses', from: 0, to: 1500 },
    { ride: null, craft: balloon, from: 2000, to: 4700, pace: 180 },
    { ride: 'boat', from: 5800, to: 7000, aboard: 5660 },
  ];
  const docks: Dock[] = [{ from: 5190, to: 5680, shore: 'left' }];
  const journey: Stretch[] = [
    { ride: null, from: 0, to: 0 },
    { ride: null, craft: train, from: 1700, to: 3900, pace: 180 },
    { ride: null, from: 5000, to: 5000, pace: 180 },
  ];
  const ground: [number, number][] = [
    [800, LAND],
    [1100, 702],
    [4300, 702],
    [4700, SNOW],
  ];

  it('flies up, on and down again, with all of them in it', () => {
    const trip = planTrip(flight, docks);
    const times = Array.from({ length: 400 }, (_, i) => (i / 399) * trip.length);
    const inAir = times.filter((t) => trip.up(1, t) > 0);
    expect(Math.max(...inAir.map((t) => trip.up(1, t)))).toBe(1);
    for (const t of inAir) {
      expect(CREW.map((p) => trip.person(p, t).on)).toEqual([1, 1, 1]);
      expect(trip.moving(0, t) || trip.moving(2, t)).toBe(false);
    }
    expect(trip.up(1, 0)).toBe(0);
    expect(trip.up(1, trip.length)).toBe(0);
    expect(trip.rideAt(1, trip.length)).toBe(4700);
    expect(trip.person(0, trip.length).on).toBe(2);
  });

  it.each([
    ['balloon', flight, docks, undefined],
    ['train', journey, [], ground],
  ] as const)('never makes anyone jump: %s', (_, way, docks, points) => {
    const trip = planTrip(way, docks, points && [...points]);
    for (const i of CREW) {
      let before = trip.person(i, 0);
      for (let t = 0.02; t <= trip.length; t += 0.02) {
        const now = trip.person(i, t);
        expect(Math.abs(now.x - before.x), `${i} at ${t}`).toBeLessThan(14);
        expect(Math.abs(now.y - before.y), `${i} at ${t}`).toBeLessThan(6);
        before = now;
      }
    }
  });

  it('walks where the ground is said to be, and as usual without', () => {
    const trip = planTrip(journey, [], ground);
    const walk = Array.from({ length: 2000 }, (_, i) => trip.person(1, (i / 1999) * trip.length));
    const yNear = (x: number) => walk.find((p) => p.step !== null && Math.abs(p.x - x) < 6)?.y;
    expect(yNear(500)).toBe(LAND);
    expect(yNear(950)).toBeCloseTo((LAND + 702) / 2, -0.5);
    expect(yNear(1300)).toBe(702);
    expect(yNear(4850)).toBe(SNOW);
    expect(planTrip(journey, []).person(1, 1).y).toBe(LAND);
  });

  it('is out of a danger once it is up in the air, or on its way', () => {
    for (const [way, i] of [
      [flight, 1],
      [journey, 1],
    ] as const) {
      const trip = planTrip(way, []);
      const at = clearBy(way, trip) * trip.length;
      expect(at).toBeLessThan(trip.length / 2);
      expect(trip.moving(i, at)).toBe(true);
    }
    const trip = planTrip(flight, docks);
    expect(trip.up(1, clearBy(flight, trip) * trip.length)).toBeGreaterThan(0.9);
  });

  it('is seen from its start by a player who was not there yesterday', () => {
    const way = lastPart({ way: flight }, 700);
    expect(way).toEqual([{ ...flight[0], from: 700 }, ...flight.slice(1)]);
    const trip = planTrip(way, docks);
    expect(trip.person(0, 0).x).toBeCloseTo(700 + RIDES.horses.seats[0][0]);
    expect(trip.up(1, clearBy(way, trip) * trip.length)).toBeGreaterThan(0.9);

    // On foot, and never too late to be seen getting on.
    expect(lastPart({ way: journey }, 600)[0]).toEqual({ ride: null, from: 600, to: 600 });
    expect(lastPart({ way: journey }, 1690)[0]).toEqual({ ride: null, from: 1400, to: 1400 });
  });

  it('goes for a forest that is walked through too', () => {
    const way: Stretch[] = [
      { ride: null, from: 0, to: 0 },
      { ride: null, from: 5000, to: 5000, pace: 150 },
    ];
    const front = { url: 'trees.webp', from: 1500, width: 1300 };
    expect(lastPart({ way, front }, 1900)).toEqual([{ ride: null, from: 1900, to: 1900 }, way[1]]);
    expect(lastPart({ way }, 1900)[0].from).toBe(3900);
  });
});
