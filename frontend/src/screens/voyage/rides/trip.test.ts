import type { Craft, Dock, Stretch } from '../../../data/voyage';
import { CREW, LAND, RIDES, SEA, SNOW } from './rides';
import { awaiting, clearBy, lastPart, planTrip, restingAt } from './trip';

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
        expect(Math.abs(now.y - before.y), `${i} at ${t}`).toBeLessThan(9);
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
    const way = lastPart(flight, 700);
    expect(way).toEqual([{ ...flight[0], from: 700 }, ...flight.slice(1)]);
    const trip = planTrip(way, docks);
    expect(trip.person(0, 0).x).toBeCloseTo(700 + RIDES.horses.seats[0][0]);
    expect(trip.up(1, clearBy(way, trip) * trip.length)).toBeGreaterThan(0.9);

    // On foot, and never too late to be seen getting on.
    expect(lastPart(journey, 600)[0]).toEqual({ ride: null, from: 600, to: 600 });
    expect(lastPart(journey, 1690)[0]).toEqual({ ride: null, from: 1400, to: 1400 });
  });

  it('goes for a forest that is walked through too', () => {
    const way: Stretch[] = [
      { ride: null, from: 0, to: 0 },
      { ride: null, from: 5000, to: 5000, pace: 150 },
    ];
    expect(lastPart(way, 1900)).toEqual([{ ride: null, from: 1900, to: 1900 }, way[1]]);
    // A storm has passed them where it begins.
    const trip = planTrip(way, []);
    expect(trip.person(0, clearBy(way, trip, 1500) * trip.length).x).toBeLessThan(1700);
  });
});

describe('a ride of a day of its own', () => {
  const craft = (kind: Craft['kind']): Craft => ({ ...balloon, kind });
  const diver: Craft = {
    ...craft('submarine'),
    reef: { url: 'reef.webp', from: 500, width: 3600 },
  };
  const onFoot = (at: number, more: Partial<Stretch> = {}): Stretch => ({
    ride: null,
    from: at,
    to: at,
    pace: 270,
    ...more,
  });
  const pier: [number, number][] = [
    [600, 702],
    [740, 660],
    [3200, 660],
    [3330, 702],
  ];
  const steamer: Stretch[] = [
    { ride: 'horses', from: -600, to: -300 },
    { ride: null, craft: craft('steamer'), from: 1000, to: 2620, pace: 270 },
    onFoot(4290),
  ];
  const submarine: Stretch[] = [
    { ride: 'boat', from: -2000, to: 50, ashore: 210 },
    { ride: null, craft: diver, from: 1080, to: 3550, pace: 270 },
    onFoot(5000),
  ];
  const yaks: Stretch[] = [
    onFoot(-1900),
    { ride: null, craft: craft('yaks'), from: 420, to: 4180, pace: 330 },
  ];
  const reindeer: Stretch[] = [
    { ride: 'sledge', from: -1900, to: -350 },
    { ride: null, craft: craft('reindeer'), from: 560, to: 2520, pace: 270 },
    onFoot(3930),
  ];
  const hills: [number, number][] = [
    [-800, LAND],
    [-300, 706],
    [2700, 706],
    [3200, LAND],
  ];

  // The crew stays on board in the evening, and goes on from there the day after.
  const inSubmarine = submarine.slice(0, 2);
  const fromSubmarine: Stretch[] = [
    { ride: null, craft: craft('submarine'), from: -1450, to: 700, ashore: 760 },
    { ride: 'boat', from: 2100, to: 4000, aboard: 1960, pace: 270 },
  ];
  const onSteamer = steamer.slice(0, 2);
  const fromSteamer: Stretch[] = [
    { ride: null, craft: craft('steamer'), from: -1450, to: 700 },
    { ride: 'boat', from: 2300, to: 4000, aboard: 2160, pace: 270 },
  ];
  const toCar: Stretch[] = [
    { ride: 'boat', from: -1900, to: -300, ashore: -160 },
    { ride: null, craft: balloon, from: 500, to: 3200, pace: 180 },
    { ride: 'car', from: 4200, to: 5200, pace: 180 },
  ];
  const walkToCar: Stretch[] = [onFoot(-1700), { ride: 'car', from: 3400, to: 4600, pace: 150 }];

  it.each([
    ['submarine', inSubmarine, fromSubmarine],
    ['steamer', onSteamer, fromSteamer],
  ])('leaves the crew on board in the evening, and goes on with it: %s', (_, evening, next) => {
    const trip = planTrip(evening, []);
    expect(CREW.map((p) => trip.person(p, trip.length).on)).toEqual([1, 1, 1]);
    expect(trip.rideAt(1, trip.length)).toBe(evening[1].to);
    expect(trip.under(1, trip.length)).toBe(0);

    for (const way of [next, lastPart(next, -45)]) {
      const on = planTrip(way, []);
      expect(CREW.map((p) => on.person(p, 0).on)).toEqual([0, 0, 0]);
      expect(on.moving(0, 1)).toBe(true);
      expect(on.rideAt(0, on.length)).toBe(700);
      expect(CREW.map((p) => on.person(p, on.length).on)).toEqual([1, 1, 1]);
    }
  });

  it('sails on the water without a reef to dive to', () => {
    const trip = planTrip(fromSubmarine, []);
    for (let t = 0; t <= trip.length; t += 0.1) expect(trip.under(0, t)).toBe(0);
  });

  it.each([
    ['balloon', toCar],
    ['walk', walkToCar],
  ])('goes on in a car that waits after a %s', (_, way) => {
    for (const seen of [way, lastPart(way, -45)]) {
      const trip = planTrip(seen, []);
      const last = seen.length - 1;
      expect(trip.moving(last, trip.length - 0.5)).toBe(true);
      expect(trip.rideAt(last, 0)).toBe(way.at(-1)!.from);
      expect(CREW.map((p) => trip.person(p, trip.length).on)).toEqual([last, last, last]);
    }
  });

  it.each([
    ['in the submarine', inSubmarine, pier],
    ['from the submarine', fromSubmarine, []],
    ['on the steamer', onSteamer, pier],
    ['from the steamer', fromSteamer, []],
    ['balloon to car', toCar, []],
    ['walk to car', walkToCar, []],
    ['steamer', steamer, pier],
    ['submarine', submarine, pier],
    ['yaks', yaks, hills],
    ['reindeer', reindeer, hills],
  ])('never makes anyone jump: %s', (_, way, ground) => {
    const trip = planTrip(way, [], ground);
    for (const i of CREW) {
      let before = trip.person(i, 0);
      for (let t = 0.02; t <= trip.length; t += 0.02) {
        const now = trip.person(i, t);
        expect(Math.abs(now.x - before.x), `${i} at ${t}`).toBeLessThan(14);
        expect(Math.abs(now.y - before.y), `${i} at ${t}`).toBeLessThan(7);
        before = now;
      }
    }
    const last = way.length - 1;
    expect(trip.rideAt(last, trip.length)).toBe(way[last].to);
    expect(trip.length).toBeLessThan(35);
  });

  it('dives only with all of them in it', () => {
    const trip = planTrip(submarine, [], pier);
    const times = Array.from({ length: 500 }, (_, i) => (i / 499) * trip.length);
    const below = times.filter((t) => trip.under(1, t) > 0);
    expect(Math.max(...below.map((t) => trip.under(1, t)))).toBeCloseTo(1);
    for (const t of below) expect(CREW.map((p) => trip.person(p, t).on)).toEqual([1, 1, 1]);
    expect(trip.under(1, trip.length)).toBe(0);
  });

  it('rides yaks up and down with the ground, and rests on them', () => {
    const trip = planTrip(yaks, [], hills);
    expect(trip.low(1, 0)).toBe(0);
    expect(trip.low(1, trip.length)).toBe(LAND - 706);
    const { on, y } = trip.person(0, trip.length);
    expect(on).toBe(1);
    expect(y).toBe(640 + LAND - 706);
    expect(Math.abs(trip.eye(trip.length) - 4180)).toBeLessThan(50);
    // On from there the day after.
    const [rest] = restingAt({ ride: null, craft: yaks[1].craft, at: 4180 });
    const next = planTrip(
      [
        { ...rest, to: 5000 },
        { ride: 'horses', from: 5500, to: 6000 },
      ],
      [],
    );
    expect(next.person(0, 0).on).toBe(0);
    expect(next.person(0, next.length).on).toBe(1);
  });

  it.each([
    ['steamer', steamer],
    ['submarine', submarine],
    ['yaks', yaks],
    ['reindeer', reindeer],
  ])('shows all of the ride after a missed day: %s', (_, way) => {
    // Where the view rests, on either side of where they get on.
    for (const seen of [-1000, 900]) {
      const seenWay = lastPart(way, seen);
      expect(seenWay.slice(-(way.length - 1))).toEqual(way.slice(1));
      expect(planTrip(seenWay, []).person(0, 0).x).toBeLessThan(way[1].from);
    }
  });

  it('begins where the view rests the day after, not where that ride began', () => {
    const way: Stretch[] = [
      { ride: null, craft: craft('yaks'), from: 0, to: 0 },
      { ride: 'horses', from: 700, to: 4000 },
    ];
    expect(lastPart(way, 600)).toEqual([{ ride: null, from: 600, to: 600 }, way[1]]);
    // Or still on it, further on.
    const on = [
      { ...way[0], to: 2000 },
      { ...way[1], from: 2500 },
    ];
    expect(lastPart(on, 600)).toEqual([{ ...on[0], from: 600 }, on[1]]);
  });

  it('has a pack that keeps ahead of the crew and stops where it stays', () => {
    const pack = [0, 145].map((ahead) => ({
      craft: craft('pack'),
      from: 320 + ahead,
      to: 4685 + ahead,
    }));
    const way: Stretch[] = [{ ride: 'horses', from: -400, to: 0 }, onFoot(4500, { pack })];
    const check = (trip: ReturnType<typeof planTrip>) => {
      for (let t = 0; t <= trip.length; t += 0.1) {
        expect(trip.packAt(1, 0, t).x - trip.person(0, t).x).toBeGreaterThan(80);
      }
      expect(trip.packAt(1, 0, trip.length)).toMatchObject({ x: 4685, walks: false });
    };
    const trip = planTrip(way, []);
    expect(trip.packAt(1, 1, 0)).toMatchObject({ x: 465, walks: false });
    expect(trip.packAt(1, 1, trip.length / 2).walks).toBe(true);
    check(trip);
    // A storm has passed them before they have come far.
    expect(trip.packAt(1, 0, clearBy(way, trip) * trip.length).x).toBeLessThan(1500);
    // Also for a player who wasn't there yesterday.
    check(planTrip(lastPart(way, 900), []));
  });

  it('has a pack that is where it stays by the end, also after a shorter walk', () => {
    const pack = [{ craft: craft('pack'), from: -430, to: 4765 }];
    const way: Stretch[] = [{ ride: 'horses', from: -1285, to: -895 }, onFoot(4435, { pack })];
    for (const seen of [way, lastPart(way, -45)]) {
      const trip = planTrip(seen, []);
      let before = trip.packAt(1, 0, 0).x;
      expect(before).toBeGreaterThanOrEqual(-430);
      for (let t = 0; t <= trip.length; t += 0.02) {
        const { x } = trip.packAt(1, 0, t);
        expect(x - before, `at ${t}`).toBeGreaterThanOrEqual(0);
        expect(x - before, `at ${t}`).toBeLessThan(14);
        before = x;
      }
      expect(before).toBeCloseTo(4765);
    }
  });

  it('does not chase a danger away when the crew is on its yaks already', () => {
    const way: Stretch[] = [
      { ride: null, craft: craft('yaks'), from: 0, to: 2000 },
      { ride: 'horses', from: 2500, to: 4000 },
    ];
    expect(clearBy(way, planTrip(way, []))).toBe(1);
  });
});

describe('the view, ahead of the crew on a phone', () => {
  const width = 390;
  const moments = Array.from({ length: 400 }, (_, i) => i / 40);
  const steps = (at: (s: number) => number) => moments.slice(1).map((s) => at(s) - at(s - 1 / 40));

  it('stands still until the crew has come to its middle, and goes along without a jolt', () => {
    const crewAt = (s: number) => 1000 + 120 * s;
    const view = awaiting(1390, width, crewAt);
    expect(view(0)).toBe(1390);
    expect(view(2.2)).toBe(1390);
    expect(view(9)).toBeCloseTo(crewAt(9));
    for (const step of steps(view)) {
      expect(step).toBeGreaterThanOrEqual(0);
      expect(step).toBeLessThanOrEqual(120 / 40 + 0.001);
    }
  });

  it('glides back calmly to a crew that would be long in coming', () => {
    const crewAt = (s: number) => 1000 + 25 * s;
    const view = awaiting(1390, width, crewAt);
    expect(view(0)).toBe(1390);
    // The middle of the crew is at its left side by then, so the first of them are in view.
    expect(crewAt(2.2) + width / 2).toBeCloseTo(view(2.2));
    for (const step of steps(view)) expect(Math.abs(step)).toBeLessThan(120 / 40);
  });
});
