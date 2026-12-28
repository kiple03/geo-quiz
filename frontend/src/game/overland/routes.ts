/** Overland's rules (ADR 0080): who borders whom, the routes, and naming a country. Pure. */
import type { JourneyLength } from '../../data/overlandResults';
import type { Country } from '../../data/types';
import { reachedOf, type Journey } from './journey';

/** How many countries a perfect route has between the ends. The server's `JourneyLength` too. */
export const BETWEEN: Readonly<Record<JourneyLength, readonly [from: number, to: number]>> = {
  short: [2, 3],
  medium: [4, 6],
  long: [7, 10],
};

/** The countries each country borders by land. */
export type Borders = ReadonlyMap<string, ReadonlySet<string>>;

/** They meet only at Ceuta and Melilla. */
const NOT_NEIGHBOURS = new Set(['ESP', 'MAR']);

const known = new WeakMap<readonly Country[], Borders>();

/** The land borders between countries, territories left out. Keep the server's `Borders` in step. */
export function bordersOf(countries: readonly Country[]): Borders {
  const before = known.get(countries);
  if (before) return before;
  const borders = new Map(
    countries.filter((c) => c.isCountry).map(({ id }) => [id, new Set<string>()]),
  );
  for (const { id, borders: others = [] } of countries) {
    for (const other of others) {
      if (!borders.has(id) || !borders.has(other)) continue;
      if (NOT_NEIGHBOURS.has(id) && NOT_NEIGHBOURS.has(other)) continue;
      borders.get(id)!.add(other);
      borders.get(other)!.add(id);
    }
  }
  known.set(countries, borders);
  return borders;
}

/** How many steps every country within reach is from `from`, going only through `within`. */
export function stepsFrom(borders: Borders, from: string, within?: ReadonlySet<string>) {
  const steps = new Map([[from, 0]]);
  // A Map goes on to what is added while it is gone through, so this is breadth first.
  for (const [at, n] of steps) {
    for (const next of borders.get(at) ?? []) {
      if (!steps.has(next) && (!within || within.has(next))) steps.set(next, n + 1);
    }
  }
  return steps;
}

/**
 * A shortest route, both ends included: of several, one with the most of `liked` in it. Only
 * through `within`, if given. Undefined if there is no way.
 */
export function shortestRoute(
  borders: Borders,
  from: string,
  to: string,
  { liked, within }: { liked?: ReadonlySet<string>; within?: ReadonlySet<string> } = {},
): string[] | undefined {
  const steps = stepsFrom(borders, from, within);
  if (!steps.has(to)) return undefined;
  const best = new Map<string, { liked: number; before?: string }>([[from, { liked: 0 }]]);
  for (const [at, n] of steps) {
    const mine = best.get(at)!.liked;
    for (const next of borders.get(at)!) {
      if (steps.get(next) !== n + 1) continue;
      const score = mine + (liked?.has(next) ? 1 : 0);
      if ((best.get(next)?.liked ?? -1) < score) best.set(next, { liked: score, before: at });
    }
  }
  const route = [to];
  for (let at = best.get(to)!.before; at !== undefined; at = best.get(at)!.before) route.push(at);
  return route.reverse();
}

/** How many shortest routes there are. */
export function countShortest(borders: Borders, from: string, to: string): number {
  const steps = stepsFrom(borders, from);
  const ways = new Map([[from, 1]]);
  for (const [at, n] of steps) {
    for (const next of borders.get(at)!) {
      if (steps.get(next) === n + 1) ways.set(next, (ways.get(next) ?? 0) + ways.get(at)!);
    }
  }
  return ways.get(to) ?? 0;
}

/** Far more than any two countries have (140 at most), so that all are shown. */
const MOST_ROUTES = 1000;

/**
 * Every shortest route, `first` first: each next is the one with the most countries that no route
 * before it had, so the first few are really different ways.
 */
export function shortestRoutes(
  borders: Borders,
  from: string,
  to: string,
  first: readonly string[],
): (readonly string[])[] {
  const back = stepsFrom(borders, to);
  const left: string[][] = [];
  const walk = (route: string[]) => {
    const at = route[route.length - 1];
    if (at === to) left.push(route);
    for (const next of borders.get(at)!) {
      if (left.length >= MOST_ROUTES) return;
      if (back.get(next) === back.get(at)! - 1) walk([...route, next]);
    }
  };
  walk([from]);

  const shown = [first];
  const seen = new Set(first);
  const rest = new Set(left.filter((route) => route.join() !== first.join()));
  while (rest.size > 0) {
    let top: { route: string[]; fresh: number } | undefined;
    for (const route of rest) {
      const fresh = route.filter((id) => !seen.has(id)).length;
      if (!top || fresh > top.fresh) top = { route, fresh };
    }
    rest.delete(top!.route);
    top!.route.forEach((id) => seen.add(id));
    shown.push(top!.route);
  }
  return shown;
}

/** A smaller country is no end of a journey: it is hard to see on the map. */
const SMALLEST_END_KM2 = 2000;

/** A new journey, its clock running from `now`. */
export function newJourney(
  countries: readonly Country[],
  length: JourneyLength,
  now: number,
  random: () => number = Math.random,
): Journey {
  const borders = bordersOf(countries);
  const [least, most] = BETWEEN[length];
  const ends = countries
    .filter(({ id, area, region }) => {
      const others = borders.get(id);
      return others && others.size > 0 && area >= SMALLEST_END_KM2 && region !== 'Oceania';
    })
    .map(({ id }) => id);
  const goalsFrom = (from: string, perfect: number) => {
    const steps = stepsFrom(borders, from);
    return ends.filter((id) => steps.get(id) === perfect + 1);
  };
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)];
  const lengths = Array.from({ length: most - least + 1 }, (_, i) => least + i);
  const perfect = pick(lengths);
  // Picked in turn until one works, so it always ends.
  const left = lengths
    .sort((a, b) => Number(b === perfect) - Number(a === perfect))
    .flatMap((n) => shuffled(ends, random).map((from) => ({ from, n })));
  for (const { from, n } of left) {
    const goals = goalsFrom(from, n);
    if (goals.length === 0) continue;
    return {
      length,
      from,
      to: pick(goals),
      perfect: n,
      named: [],
      clock: { kind: 'running', since: now, before: 0 },
    };
  }
  throw new Error(`No journey is ${length}`);
}

function shuffled<T>(list: readonly T[], random: () => number): T[] {
  return list
    .map((item) => ({ item, at: random() }))
    .sort((a, b) => a.at - b.at)
    .map(({ item }) => item);
}

/** Whether a journey left earlier can still be made: the borders may have changed since. */
export const fitsBorders = (borders: Borders, { from, to, perfect, named }: Journey): boolean =>
  named.every(({ id }) => borders.has(id)) && stepsFrom(borders, from).get(to) === perfect + 1;

/**
 * The journey after naming a country not on the route yet: it is on it if it borders what is
 * reached, from either end.
 */
export function nameCountry(borders: Borders, journey: Journey, id: string): Journey {
  const reached = reachedOf(journey);
  const ok = [...borders.get(id)!].some((other) => reached.has(other));
  return { ...journey, named: [...journey.named, { id, ok }] };
}

/** The player's own way from end to end, once there is one. */
export const lineOf = (borders: Borders, journey: Journey): string[] | undefined =>
  shortestRoute(borders, journey.from, journey.to, { within: reachedOf(journey) });

/** A step of a line on the map, from one country to a neighbour. */
export type Leg = readonly [from: string, to: string];

export const legsOf = (route: readonly string[]): Leg[] =>
  route.slice(1).map((id, i) => [route[i], id]);

/** The ways so far: from every country reached to the one before it, on the way from its end. */
export function legsSoFar(borders: Borders, journey: Journey): Leg[] {
  const reached = reachedOf(journey);
  return [journey.from, journey.to].flatMap((end) => {
    const legs: Leg[] = [];
    const seen = new Set([end]);
    for (const at of seen) {
      for (const next of borders.get(at)!) {
        if (!reached.has(next) || seen.has(next)) continue;
        seen.add(next);
        legs.push([at, next]);
      }
    }
    return legs;
  });
}

/** How many countries are still missing between the two ends. */
export function countriesLeft(borders: Borders, journey: Journey): number {
  const reached = reachedOf(journey);
  const missing = new Map([[journey.from, 0]]);
  const queue = [journey.from];
  for (const at of queue) {
    for (const next of borders.get(at)!) {
      const n = missing.get(at)! + (reached.has(next) ? 0 : 1);
      if (n >= (missing.get(next) ?? Infinity)) continue;
      missing.set(next, n);
      queue.push(next);
    }
  }
  return missing.get(journey.to)!;
}
