import type { Dock, Stop, Stretch, Voyage, VoyageArrival } from '../../../data/voyage';
import {
  CRAFTS,
  CREW,
  DOCK,
  LAND,
  ON_FOOT,
  RIDES,
  SEA,
  SNOW,
  STRIDE,
  carrierOf,
  clamp,
  gently,
  stepAt,
} from './rides';

/**
 * The timetable of a day's journey: who is where at every moment (in seconds), so that the crew
 * gets off one ride, walks and gets on the next. Pure: `film.ts` puts it on the page.
 */
export interface Trip {
  /** How long it takes. */
  length: number;
  /** The middle of a stretch's ride. */
  rideAt(stretch: number, t: number): number;
  moving(stretch: number, t: number): boolean;
  /** How much of a balloon's height it is at: 0 on the ground, 1 up in the air. */
  up(stretch: number, t: number): number;
  person(i: number, t: number): Person;
  /** What the view follows: the middle of the crew, softened. */
  eye(t: number): number;
}

export interface Person {
  x: number;
  /** Where their feet are. */
  y: number;
  /** The stretch whose ride they are on; null on foot. */
  on: number | null;
  /** The step of their walk; null while they stand or sit. */
  step: number | null;
}

/** Getting on or off an animal or the sledge, and the short step between a boat and a dock. */
const MOUNT_S = 0.7;
const STEP_S = 0.42;
/** They go to the end of the boat first, this far from its middle, so that step is short. */
const BOW = 70;
const FLOOR = SEA - 38;
const WALK_SPEED = 250;
const ABOARD_SPEED = 170;
/** One after the other. */
const APART_S = 0.42;
const ON_APART_S = 0.38;
/** Beside an animal, not in it. */
const DOWN_BESIDE = 56;
const UP_BESIDE = 40;

type Piece = { from: number; to: number } & (
  | { kind: 'riding'; on: number }
  | { kind: 'aboard'; on: number; x: Way; y: Way }
  | { kind: 'hop'; x: Way; y: Way; height: number }
  | { kind: 'walking'; x: Way; ground: (x: number) => number }
);
type Way = readonly [number, number];

const mix = ([a, b]: Way, t: number) => a + (b - a) * t;

/** The share of the way after `t` of `length` seconds, speeding up and slowing down for `gentle`. */
function ramp(t: number, length: number, gentle: number): number {
  if (t <= 0) return 0;
  if (t >= length) return 1;
  const speed = 1 / (length - gentle);
  if (t < gentle) return (speed * t * t) / (2 * gentle);
  if (t > length - gentle) return 1 - (speed * (length - t) ** 2) / (2 * gentle);
  return speed * (t - gentle / 2);
}

/** A dock is a little higher than the ground: one goes up at its shore. */
function groundWith(docks: readonly Dock[], usual: number, points: VoyageArrival['ground'] = []) {
  return (x: number) => {
    const after = points.findIndex(([at]) => at > x);
    const [next, before] = [points[after], points[after - 1]];
    const base =
      after < 0
        ? (points.at(-1)?.[1] ?? usual)
        : mix(
            [before?.[1] ?? next[1], next[1]],
            before ? (x - before[0]) / (next[0] - before[0]) : 1,
          );
    const dock = docks.find(({ from, to }) => x > from - 26 && x < to + 26);
    if (!dock) return base;
    return dock.shore === 'left'
      ? mix([base, DOCK], gently((x - dock.from + 26) / 40))
      : mix([DOCK, base], gently((x - dock.to + 14) / 40));
  };
}

/** No journey yet: the crew rests. */
export const restingAt = ({ ride, at }: Stop): Stretch[] => [{ ride, from: at, to: at }];

/**
 * Yesterday was missed, or the player has just joined: the crew never stood there. It isn't seen
 * before the round, and comes out of the mist after it.
 */
export const joinsToday = ({ days, danger }: Pick<Voyage, 'days' | 'danger'>) =>
  !danger && days.at(-1)?.missed === true;

/** So much of the way (px) a player sees who wasn't there yesterday. */
const LAST_PART = 1100;
/** At least this far (px) before a balloon or train, so that the crew is seen getting on. */
const BEFORE_CRAFT = 300;

/**
 * The last part of the way there: the crew is already at sea or on the road. With a balloon, a
 * train or a walk through the forest it is all of that, from `seen` on, where the view rests: a
 * start further on, and the view would rush past it to get to the crew.
 */
export function lastPart(
  { way, front }: Pick<VoyageArrival, 'way' | 'front'>,
  seen: number,
): Stretch[] {
  const last = way[way.length - 1].to - LAST_PART;
  const craft = way.find((stretch) => stretch.craft);
  const from =
    craft || front ? Math.min(last, seen, craft ? craft.from - BEFORE_CRAFT : seen) : last;
  const next = way.findIndex((stretch) => stretch.to > from);
  const rest = way.slice(next);
  // Between two rides they walk.
  return rest[0].from > from && next > 0
    ? [{ ride: null, from, to: from }, ...rest]
    : [{ ...rest[0], from: Math.max(from, rest[0].from) }, ...rest.slice(1)];
}

/**
 * When a danger has to have left the crew, as a share of the trip. It hides the shore and the dock:
 * when they first change between a boat and land, the first of them gets off, or, if they set off on
 * foot, aboard. A balloon rises out of it, and a train leaves it behind. 1: none of these.
 */
export function clearBy(way: readonly Stretch[], trip: Trip): number {
  const [first, next] = way;
  const steps = Math.ceil(trip.length * 25);
  const craft = way.findIndex((stretch) => stretch.craft);
  if (craft >= 0) {
    const { height } = CRAFTS[way[craft].craft!.kind];
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * trip.length;
      if (height ? trip.up(craft, t) > 0.9 : trip.moving(craft, t)) return i / steps;
    }
  }
  if (!next || (first.ride !== 'boat' && next.ride !== 'boat')) return 1;
  for (let i = 0; i <= steps; i++) {
    const on = CREW.map((p) => trip.person(p, (i / steps) * trip.length).on);
    if (first.ride ? on.some((stretch) => stretch !== 0) : on.includes(1)) return i / steps;
  }
  return 1;
}

/** The middle of what is seen after the round. */
export const middleOf = ({ view, way }: Pick<VoyageArrival, 'view' | 'way'>) =>
  view ?? way[way.length - 1].to;

export function planTrip(
  stretches: readonly Stretch[],
  docks: readonly Dock[],
  points?: VoyageArrival['ground'],
): Trip {
  const crew: Piece[][] = CREW.map(() => []);
  const rides = new Map<number, { from: number; to: number }>();
  let now = 0;

  const travel = (i: number) => {
    const { ride, from, to } = stretches[i];
    const carrier = carrierOf(stretches[i]);
    if (!carrier || from === to) return;
    const end = now + Math.abs(to - from) / carrier.speed + (ride ? RIDES[ride].gentle : 0);
    rides.set(i, { from: now, to: end });
    for (const pieces of crew) pieces.push({ kind: 'riding', on: i, from: now, to: end });
    now = end;
  };

  const change = (i: number) => {
    const [before, after] = [stretches[i - 1], stretches[i]];
    const snow = before.ride === 'sledge' || after.ride === 'sledge';
    const ground = groundWith(docks, snow ? SNOW : LAND, points);
    const ends: number[] = [];
    let lastOn = -Infinity;
    crew.forEach((pieces, p) => {
      let t = now;
      const add = (length: number, piece: (span: { from: number; to: number }) => Piece) => {
        if (length <= 0) return;
        pieces.push(piece({ from: t, to: t + length }));
        t += length;
      };
      const stand = (x: number, length: number) =>
        add(length, (span) => ({ ...span, kind: 'walking', x: [x, x], ground }));

      let x = before.to + ON_FOOT[p];
      const off = carrierOf(before);
      if (off) {
        const herd = before.ride && RIDES[before.ride].herd;
        const [dx, y] = off.seats[p];
        const seat = before.to + dx;
        add(0.25 + p * APART_S, (span) => ({ ...span, kind: 'riding', on: i - 1 }));
        x = before.ashore ?? seat + (herd ? DOWN_BESIDE : 0);
        if (before.ride === 'boat') {
          add((BOW - dx) / ABOARD_SPEED, (span) => ({
            ...span,
            kind: 'aboard',
            on: i - 1,
            x: [dx, BOW],
            y: [y, FLOOR],
          }));
          add(STEP_S, (span) => ({
            ...span,
            kind: 'hop',
            x: [before.to + BOW, x],
            y: [FLOOR, ground(x)],
            height: 14,
          }));
        } else {
          add(MOUNT_S, (span) => ({
            ...span,
            kind: 'hop',
            x: [seat, x],
            y: [y, ground(x)],
            height: 18,
          }));
        }
      } else {
        stand(x, 0.25 + p * 0.12);
      }

      const info = carrierOf(after);
      const herd = after.ride && RIDES[after.ride].herd;
      const [dx, y] = info ? info.seats[p] : [ON_FOOT[p], LAND];
      const goal = after.aboard ?? after.from + dx - (herd ? UP_BESIDE : 0);
      const start = x;
      add(Math.abs(goal - start) / (after.pace ?? WALK_SPEED) + 0.35, (span) => ({
        ...span,
        kind: 'walking',
        x: [start, goal],
        ground,
      }));
      if (info) {
        stand(goal, lastOn + ON_APART_S - t);
        lastOn = t;
        if (after.ride === 'boat') {
          add(STEP_S, (span) => ({
            ...span,
            kind: 'hop',
            x: [goal, after.from - BOW],
            y: [ground(goal), FLOOR],
            height: 14,
          }));
          add((BOW + dx) / ABOARD_SPEED, (span) => ({
            ...span,
            kind: 'aboard',
            on: i,
            x: [-BOW, dx],
            y: [FLOOR, y],
          }));
        } else {
          add(MOUNT_S, (span) => ({
            ...span,
            kind: 'hop',
            x: [goal, after.from + dx],
            y: [ground(goal), y],
            height: 20,
          }));
        }
      }
      ends.push(t);
    });
    now = Math.max(...ends) + 0.25;
    crew.forEach((pieces, p) => {
      const rest = { from: ends[p], to: now };
      const x = after.from + ON_FOOT[p];
      pieces.push(
        carrierOf(after)
          ? { ...rest, kind: 'riding', on: i }
          : { ...rest, kind: 'walking', x: [x, x], ground },
      );
    });
  };

  stretches.forEach((_, i) => {
    if (i > 0) change(i);
    travel(i);
  });
  const length = now;

  const rideAt = (i: number, t: number) => {
    const { ride, craft, from, to } = stretches[i];
    const time = rides.get(i);
    if (!time) return from;
    const length = time.to - time.from;
    const share = craft
      ? CRAFTS[craft.kind].pace((t - time.from) / length)
      : ramp(t - time.from, length, RIDES[ride!].gentle);
    return mix([from, to], share);
  };
  const up = (i: number, t: number) => {
    const time = rides.get(i);
    const { craft } = stretches[i];
    if (!time || !craft) return 0;
    const { height, rise } = CRAFTS[craft.kind];
    return height === 0 ? 0 : gently((t - time.from) / rise) * gently((time.to - t) / rise);
  };
  const moving = (i: number, t: number) => {
    const time = rides.get(i);
    return time !== undefined && t > time.from + 0.05 && t < time.to - 0.05;
  };

  const person = (i: number, t: number): Person => {
    const piece = crew[i].findLast(({ from }) => t >= from) ?? crew[i][0];
    const part = clamp((t - piece.from) / (piece.to - piece.from));
    switch (piece.kind) {
      case 'riding': {
        const [dx, y] = carrierOf(stretches[piece.on])!.seats[i];
        return { x: rideAt(piece.on, t) + dx, y, on: piece.on, step: null };
      }
      case 'aboard': {
        const dx = mix(piece.x, part);
        return {
          x: rideAt(piece.on, t) + dx,
          y: mix(piece.y, part),
          on: piece.on,
          step: stepAt(dx, STRIDE),
        };
      }
      case 'hop':
        return {
          x: mix(piece.x, gently(part)),
          y: mix(piece.y, part) - Math.sin(Math.PI * part) * piece.height,
          on: null,
          step: null,
        };
      case 'walking': {
        const x = mix(piece.x, ramp(t - piece.from, piece.to - piece.from, 0.35));
        const walks = piece.x[0] !== piece.x[1] && t < piece.to;
        return { x, y: piece.ground(x), on: null, step: walks ? stepAt(x, STRIDE) : null };
      }
    }
  };

  const middle = (t: number) =>
    CREW.reduce<number>((sum, i) => sum + person(i, t).x, 0) / CREW.length;
  /** Over a second to each side. */
  const eye = (t: number) => {
    let sum = 0;
    for (let i = -5; i <= 5; i++) sum += middle(Math.min(length, Math.max(0, t + i / 5)));
    return sum / 11;
  };
  return { length, rideAt, moving, up, person, eye };
}
