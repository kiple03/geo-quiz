import type { Dock, Stop, Stretch, Voyage, VoyageArrival } from '../../../data/voyage';
import { planDive } from './divePlan';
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
  /** How far a submarine has dived: 0 at the surface, 1 under water. */
  under(stretch: number, t: number): number;
  /** So much lower than in its picture a craft is that goes on the ground. */
  low(stretch: number, t: number): number;
  /** What walks in front of the crew to a stretch. */
  packAt(stretch: number, n: number, t: number): { x: number; low: number; walks: boolean };
  person(i: number, t: number): Person;
  /** What the view follows: the middle of the crew or of its craft, softened. */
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
const MOUNT_S = 0.47;
const STEP_S = 0.28;
/** They go to the end of the boat first, this far from its middle, so that step is short. */
const BOW = 70;
const FLOOR = SEA - 38;
const WALK_SPEED = 350;
/** So much faster than the pace that a day itself says: those were made for slower journeys. */
const PACE_UP = 1.4;
const WALK_GENTLE = 0.35;
/** So much further on the view is (px) while they walk behind a pack. */
const PACK_AHEAD = 130;
const ABOARD_SPEED = 255;
/** One after the other. */
const APART_S = 0.28;
const ON_APART_S = 0.25;
/** They stand still so long before and after they change. */
const STANDS_S = 0.17;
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

/** Over so many px the view sets off with the crew. */
const SETS_OFF = 60;

/**
 * How far the view has gone when it is `ahead` of the crew at first: it waits until the crew,
 * now `far` past where the view waits (or not there yet), comes to its middle, and goes along.
 */
function awaited(far: number, ahead: number): number {
  const soft = Math.min(SETS_OFF, ahead);
  if (far <= -soft) return 0;
  return far >= soft ? far : (far + soft) ** 2 / (4 * soft);
}

/** The crew's middle is to be in view after so many seconds, or the view glides back to them for so long. */
const SEEN_BY_S = 2.2;
const GLIDE_S = 3.5;

/**
 * Where the view is after some seconds, in px, if it is ahead of the crew at first. `crewAt` is
 * where the view has them in its middle.
 */
export function awaiting(start: number, width: number, crewAt: (seconds: number) => number) {
  const ahead = start - crewAt(0);
  const late = start - crewAt(SEEN_BY_S) - width / 2;
  const back = Math.max(0, late) / gently(SEEN_BY_S / GLIDE_S);
  return (seconds: number) => {
    const waits = start - back * gently(seconds / GLIDE_S);
    return waits + awaited(crewAt(seconds) - waits, ahead);
  };
}

/**
 * The share of the way after `t` of `length` seconds, speeding up and slowing down for `gentle`, or
 * for half of a short way each.
 */
function ramp(t: number, length: number, longest: number): number {
  const gentle = Math.min(longest, length / 2);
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
export const restingAt = ({ ride, craft, at }: Stop): Stretch[] => [
  { ride, craft, from: at, to: at },
];

/**
 * Yesterday was missed, or the player has just joined: the crew never stood there. It isn't seen
 * before the round, and comes out of the mist after it.
 */
export const joinsToday = ({ days, danger }: Pick<Voyage, 'days' | 'danger'>) =>
  !danger && days.at(-1)?.missed === true;

/** So much of the way (px) a player sees at least who wasn't there yesterday. */
const LAST_PART = 1100;
/** At least this far (px) before a balloon, a train or the like, so that the crew is seen getting on. */
const BEFORE_CRAFT = 300;

/**
 * The last part of the way there: the crew is already at sea or on the road. It is all of the way
 * from `seen` on, where the view rests: from further on, the view would rush past the rest. A
 * balloon, a train or another ride of the day's own is seen from before they get on.
 */
export function lastPart(way: readonly Stretch[], seen: number): Stretch[] {
  // Not the one they were on already the day before.
  const craft = way.slice(1).find((stretch) => stretch.craft);
  const begins = craft?.from ?? way.find((stretch) => stretch.pack)?.pack![0].from ?? Infinity;
  const from = Math.min(seen, way[way.length - 1].to - LAST_PART, begins - BEFORE_CRAFT);
  const next = way.findIndex((stretch) => stretch.to > from);
  const rest = way.slice(next);
  // Between two rides they walk.
  return rest[0].from > from && next > 0
    ? [{ ride: null, from, to: from }, ...rest]
    : [{ ...rest[0], from: Math.max(from, rest[0].from) }, ...rest.slice(1)];
}

/** Of a walk behind a pack: a danger is gone after so much of it. */
const CLEAR_PART = 0.2;

/**
 * When a danger has to have left the crew, as a share of the trip. It hides the shore and the dock:
 * when they first change between a boat and land, the first of them gets off, or, if they set off on
 * foot, aboard. A balloon rises out of it, and another craft leaves it behind. 1: none of these.
 */
export function clearBy(way: readonly Stretch[], trip: Trip, front?: number): number {
  const [first, next] = way;
  const steps = Math.ceil(trip.length * 25);
  // Not what they are on already the day after: they set off on it at once.
  const craft = way.findIndex((stretch, i) => i > 0 && stretch.craft);
  if (craft >= 0) {
    const { height } = CRAFTS[way[craft].craft!.kind];
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * trip.length;
      if (height ? trip.up(craft, t) > 0.9 : trip.moving(craft, t)) return i / steps;
    }
  }
  // They walk to something worth seeing: it is clear once they have gone a part of the way.
  const packed = way.findIndex((stretch) => stretch.pack);
  if (packed >= 0) {
    const { from, to } = way[packed].pack![0];
    for (let i = 0; i <= steps; i++) {
      const { x } = trip.packAt(packed, 0, (i / steps) * trip.length);
      if (x - from > (to - from) * CLEAR_PART) return i / steps;
    }
  }
  // The forest they walk through begins at `front`.
  if (front !== undefined) {
    for (let i = 0; i <= steps; i++) {
      if (trip.eye((i / steps) * trip.length) > front) return i / steps;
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
  const dives = new Map<number, ReturnType<typeof planDive>>();
  /** How the first of the crew walks to a stretch: its pack keeps ahead of them. */
  const walks = new Map<number, { from: number; to: number; x: Way }>();
  const usualGround = groundWith(docks, LAND, points);
  const lowAt = (craft: Stretch['craft'], x: number) => {
    const feet = craft && CRAFTS[craft.kind].feet;
    return feet === undefined ? 0 : usualGround(x) - feet;
  };
  /** From the middle of what carries them, and on the painting. */
  const seatOf = (i: number, p: number, x: number) => {
    const [dx, y] = carrierOf(stretches[i])!.seats[p];
    return [dx, y + lowAt(stretches[i].craft, x)] as const;
  };
  let now = 0;

  const travel = (i: number) => {
    const { craft, from, to } = stretches[i];
    const carrier = carrierOf(stretches[i]);
    if (!carrier || from === to) return;
    const distance = Math.abs(to - from);
    if (craft?.kind === 'submarine') dives.set(i, planDive(distance));
    const end = now + (dives.get(i)?.seconds ?? distance / carrier.speed + (carrier.gentle ?? 0));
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
        const [dx, y] = seatOf(i - 1, p, before.to);
        const seat = before.to + dx;
        add(STANDS_S + p * APART_S, (span) => ({ ...span, kind: 'riding', on: i - 1 }));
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
        stand(x, STANDS_S + p * 0.08);
      }

      const info = carrierOf(after);
      const herd = after.ride && RIDES[after.ride].herd;
      const [dx, y] = info ? seatOf(i, p, after.from) : [ON_FOOT[p], LAND];
      const goal = after.aboard ?? after.from + dx - (herd ? UP_BESIDE : 0);
      const start = x;
      const walk =
        Math.abs(goal - start) / (after.pace ? after.pace * PACE_UP : WALK_SPEED) + WALK_GENTLE;
      if (p === 0) walks.set(i, { from: t, to: t + walk, x: [start, goal] });
      add(walk, (span) => ({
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
    now = Math.max(...ends) + STANDS_S;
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
    const share =
      dives.get(i)?.share(t - time.from) ??
      (craft && CRAFTS[craft.kind].pace?.((t - time.from) / length)) ??
      ramp(t - time.from, length, carrierOf({ ride, craft })!.gentle ?? 0);
    return mix([from, to], share);
  };
  const under = (i: number, t: number) => dives.get(i)?.under(t - rides.get(i)!.from) ?? 0;
  const low = (i: number, t: number) => lowAt(stretches[i].craft, rideAt(i, t));
  const packAt = (i: number, n: number, t: number) => {
    const { craft, from, to } = stretches[i].pack![n];
    const walk = walks.get(i);
    // Nobody walks: the crew is there already.
    if (!walk) return { x: to, low: lowAt(craft, to), walks: false };
    // From its end: after a missed day the crew's way is a little shorter, and it would jump there.
    const left =
      (1 - ramp(t - walk.from, walk.to - walk.from, WALK_GENTLE)) * (walk.x[1] - walk.x[0]);
    const x = Math.min(to, Math.max(from, to - left));
    return { x, low: lowAt(craft, x), walks: x > from && t > walk.from && t < walk.to };
  };
  const up = (i: number, t: number) => {
    const time = rides.get(i);
    const { craft } = stretches[i];
    if (!time || !craft) return 0;
    const { height, rise = 1 } = CRAFTS[craft.kind];
    return !height ? 0 : gently((t - time.from) / rise) * gently((time.to - t) / rise);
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
        const at = rideAt(piece.on, t);
        const [dx, y] = seatOf(piece.on, i, at);
        return { x: at + dx, y, on: piece.on, step: null };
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
        const x = mix(piece.x, ramp(t - piece.from, piece.to - piece.from, WALK_GENTLE));
        const walks = piece.x[0] !== piece.x[1] && t < piece.to;
        return { x, y: piece.ground(x), on: null, step: walks ? stepAt(x, STRIDE) : null };
      }
    }
  };

  const looksAt = (i: number, t: number) => {
    const { x, on } = person(i, t);
    const craft = on === null ? undefined : stretches[on].craft;
    const look = craft && CRAFTS[craft.kind].look;
    return look === undefined ? x : rideAt(on!, t) + look;
  };
  /** The pack in front is in view too. */
  const packAhead = (t: number) => {
    const walk = walks.get(stretches.findIndex(({ pack }) => pack));
    return walk ? PACK_AHEAD * gently((t - walk.from) / 1.5) * gently((walk.to - t) / 1.5) : 0;
  };
  const middle = (t: number) =>
    CREW.reduce<number>((sum, i) => sum + looksAt(i, t), 0) / CREW.length + packAhead(t);
  /** Over a second to each side. */
  const eye = (t: number) => {
    let sum = 0;
    for (let i = -5; i <= 5; i++) sum += middle(Math.min(length, Math.max(0, t + i / 5)));
    return sum / 11;
  };
  return { length, rideAt, moving, up, under, low, packAt, person, eye };
}
