import type { Dock, Stop, Stretch, Voyage, VoyageArrival } from '../../../data/voyage';
import { CREW, DOCK, LAND, ON_FOOT, RIDES, SEA, SNOW, STRIDE, stepAt } from './rides';
import { USUAL, type Tempo } from './tempo';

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

const clamp = (t: number) => Math.min(1, Math.max(0, t));
const mix = ([a, b]: Way, t: number) => a + (b - a) * t;
export const gently = (t: number) => clamp(t) ** 2 * (3 - 2 * clamp(t));

/** Over so many px the view sets off with the crew. */
const SETS_OFF = 60;

/**
 * How far the view has gone when it is `ahead` of the crew at first: it waits until the crew,
 * now `far` past where the view waits (or not there yet), comes to its middle, and goes along.
 */
export function awaited(far: number, ahead: number): number {
  const soft = Math.min(SETS_OFF, ahead);
  if (far <= -soft) return 0;
  return far >= soft ? far : (far + soft) ** 2 / (4 * soft);
}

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
function groundWith(docks: readonly Dock[], base: number) {
  return (x: number) => {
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

/** So much of the way (px) a player sees at least who wasn't there yesterday. */
const LAST_PART = 1100;

/**
 * The last part of the way there: the crew is already at sea or on the road. It is all of the way
 * from `seen` on, where the view rests: from further on, the view would rush past the rest.
 */
export function lastPart(way: readonly Stretch[], seen: number): Stretch[] {
  const from = Math.min(seen, way[way.length - 1].to - LAST_PART);
  const next = way.findIndex((stretch) => stretch.to > from);
  const rest = way.slice(next);
  // Between two rides they walk.
  return rest[0].from > from && next > 0
    ? [{ ride: null, from, to: from }, ...rest]
    : [{ ...rest[0], from: Math.max(from, rest[0].from) }, ...rest.slice(1)];
}

/**
 * When the crew changes between a boat and land first, as a share of the trip: then the first of
 * them gets off, or, if they set off on foot, aboard. 1: they don't.
 */
export function atShore([first, next]: readonly Stretch[], trip: Trip): number {
  if (!next || (first.ride !== 'boat' && next.ride !== 'boat')) return 1;
  const steps = Math.ceil(trip.length * 25);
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
  tempo: Tempo = USUAL,
): Trip {
  const crew: Piece[][] = CREW.map(() => []);
  const rides = new Map<number, { from: number; to: number }>();
  let now = 0;

  const travel = (i: number) => {
    const { ride, from, to } = stretches[i];
    if (!ride || from === to) return;
    const end = now + Math.abs(to - from) / (RIDES[ride].speed * tempo.ride) + RIDES[ride].gentle;
    rides.set(i, { from: now, to: end });
    for (const pieces of crew) pieces.push({ kind: 'riding', on: i, from: now, to: end });
    now = end;
  };

  const change = (i: number) => {
    const [before, after] = [stretches[i - 1], stretches[i]];
    const snow = before.ride === 'sledge' || after.ride === 'sledge';
    const ground = groundWith(docks, snow ? SNOW : LAND);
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
      if (before.ride) {
        const { seats, herd } = RIDES[before.ride];
        const [dx, y] = seats[p];
        const seat = before.to + dx;
        add((0.25 + p * APART_S) / tempo.change, (span) => ({
          ...span,
          kind: 'riding',
          on: i - 1,
        }));
        x = before.ashore ?? seat + (herd ? DOWN_BESIDE : 0);
        if (before.ride === 'boat') {
          add((BOW - dx) / (ABOARD_SPEED * tempo.change), (span) => ({
            ...span,
            kind: 'aboard',
            on: i - 1,
            x: [dx, BOW],
            y: [y, FLOOR],
          }));
          add(STEP_S / tempo.change, (span) => ({
            ...span,
            kind: 'hop',
            x: [before.to + BOW, x],
            y: [FLOOR, ground(x)],
            height: 14,
          }));
        } else {
          add(MOUNT_S / tempo.change, (span) => ({
            ...span,
            kind: 'hop',
            x: [seat, x],
            y: [y, ground(x)],
            height: 18,
          }));
        }
      } else {
        stand(x, (0.25 + p * 0.12) / tempo.change);
      }

      const info = after.ride && RIDES[after.ride];
      const [dx, y] = info ? info.seats[p] : [ON_FOOT[p], LAND];
      const goal = after.aboard ?? after.from + dx - (info?.herd ? UP_BESIDE : 0);
      const start = x;
      add(Math.abs(goal - start) / (WALK_SPEED * tempo.walk) + 0.35, (span) => ({
        ...span,
        kind: 'walking',
        x: [start, goal],
        ground,
      }));
      if (info) {
        stand(goal, lastOn + ON_APART_S / tempo.change - t);
        lastOn = t;
        if (after.ride === 'boat') {
          add(STEP_S / tempo.change, (span) => ({
            ...span,
            kind: 'hop',
            x: [goal, after.from - BOW],
            y: [ground(goal), FLOOR],
            height: 14,
          }));
          add((BOW + dx) / (ABOARD_SPEED * tempo.change), (span) => ({
            ...span,
            kind: 'aboard',
            on: i,
            x: [-BOW, dx],
            y: [FLOOR, y],
          }));
        } else {
          add(MOUNT_S / tempo.change, (span) => ({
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
    now = Math.max(...ends) + 0.25 / tempo.change;
    crew.forEach((pieces, p) => {
      const rest = { from: ends[p], to: now };
      const x = after.from + ON_FOOT[p];
      pieces.push(
        after.ride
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
    const { ride, from, to } = stretches[i];
    const time = rides.get(i);
    if (!ride || !time) return from;
    return mix([from, to], ramp(t - time.from, time.to - time.from, RIDES[ride].gentle));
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
        const [dx, y] = RIDES[stretches[piece.on].ride ?? 'boat'].seats[i];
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
  return { length, rideAt, moving, person, eye };
}
