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

/** Countries that meet only at a part of one of them overseas, which doesn't count here. */
const MEET_OVERSEAS: Readonly<Record<string, string>> = {
  'BRA-FRA': 'French Guiana doesn’t count as a border',
  'FRA-SUR': 'French Guiana doesn’t count as a border',
  'ESP-MAR': 'Ceuta and Melilla don’t count as a border',
};
const meetOverseas = (a: string, b: string): string | undefined =>
  MEET_OVERSEAS[[a, b].sort().join('-')];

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
      if (meetOverseas(id, other)) continue;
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

/**
 * The countries of all the shortest routes, by their step on the way. One of each step isn't
 * always a route: the countries next to each other must border.
 */
export function perfectSteps(borders: Borders, from: string, to: string): string[][] {
  const steps = stepsFrom(borders, from);
  const back = stepsFrom(borders, to);
  const total = steps.get(to) ?? 0;
  const all = Array.from({ length: Math.max(0, total - 1) }, (): string[] => []);
  for (const [id, n] of steps) {
    if (n > 0 && n < total && n + back.get(id)! === total) all[n - 1].push(id);
  }
  return all;
}

/** The shortest route by a country of `perfectSteps`, with as much of `route` left as can be. */
export function routeBy(borders: Borders, route: readonly string[], id: string): string[] {
  const liked = new Set(route);
  const toIt = shortestRoute(borders, route[0], id, { liked })!;
  const onward = shortestRoute(borders, id, route[route.length - 1], { liked })!;
  return [...toIt, ...onward.slice(1)];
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

/**
 * Whether a journey left earlier can still be made just as it was: the borders, or the rule, may
 * have changed since.
 */
export function fitsBorders(borders: Borders, journey: Journey): boolean {
  const { from, to, perfect, named } = journey;
  if (!named.every(({ id }) => borders.has(id))) return false;
  if (stepsFrom(borders, from).get(to) !== perfect + 1) return false;
  const again = named.reduce<Journey>((so, { id }) => nameCountry(borders, so, id), {
    ...journey,
    named: [],
  });
  return again.named.every(({ ok }, i) => ok === named[i].ok);
}

/**
 * The journey after naming a country not on the route yet: it is on it if it borders what is
 * reached from the start. Bordering only the destination isn't enough.
 */
export function nameCountry(borders: Borders, journey: Journey, id: string): Journey {
  const reached = reachedOf(journey);
  const ok = [...borders.get(id)!].some((other) => other !== journey.to && reached.has(other));
  return { ...journey, named: [...journey.named, { id, ok }] };
}

/**
 * Why a country that would be wrong really does border what is reached, so naming it is free: a
 * player who knows of French Guiana isn't wrong.
 */
export function overseasOnly(borders: Borders, journey: Journey, id: string): string | undefined {
  if (nameCountry(borders, journey, id).named.at(-1)!.ok) return undefined;
  return [...reachedOf(journey)]
    .filter((other) => other !== journey.to)
    .map((other) => meetOverseas(other, id))
    .find(Boolean);
}

/**
 * The country to show a player who is stuck: the next one on a shortest way on from what they
 * have reached. Of several, one on a perfect route, and one that goes on from the country named last.
 */
export function countryToShow(borders: Borders, journey: Journey): string {
  const reached = reachedOf(journey);
  const left = stepsFrom(borders, journey.to);
  const perfect = new Set(perfectSteps(borders, journey.from, journey.to).flat());
  return [...reached]
    .filter((id) => id !== journey.to)
    .reverse()
    .flatMap((id) => [...borders.get(id)!])
    .filter((id) => !reached.has(id))
    .reduce((best, id) => {
      const nearer = left.get(best)! - left.get(id)! || +perfect.has(id) - +perfect.has(best);
      return nearer > 0 ? id : best;
    });
}

/** The journey after showing them that country. */
export function showCountry(borders: Borders, journey: Journey): Journey {
  const shown = { id: countryToShow(borders, journey), ok: true, shown: true as const };
  return { ...journey, named: [...journey.named, shown] };
}

/** How many countries the player's route has more than a perfect one, detours too. */
export const longerThanPerfect = ({ named, perfect }: Journey): number =>
  named.filter(({ ok }) => ok).length - perfect;

/** Whether a country that didn't border was only named too early: it is on the way, or could be. */
export const isEarly = (id: string, reached: ReadonlySet<string>, perfect: ReadonlySet<string>) =>
  reached.has(id) || perfect.has(id);

/** The player's own way from end to end, once there is one. */
export const lineOf = (borders: Borders, journey: Journey): string[] | undefined =>
  shortestRoute(borders, journey.from, journey.to, { within: reachedOf(journey) });

/** A step of a line on the map, from one country to a neighbour. */
export type Leg = readonly [from: string, to: string];

export const legsOf = (route: readonly string[]): Leg[] =>
  route.slice(1).map((id, i) => [route[i], id]);

/**
 * The way the player went, detours too: to every country named from the neighbour named last
 * before it, and on to the destination from the last. So a leg never changes as more
 * countries are named, and no shorter way is shown than the one taken.
 */
export function legsTaken(borders: Borders, { from, to, named }: Journey): Leg[] {
  const legs: Leg[] = [];
  const reached = [from];
  for (const { id, ok } of named) {
    if (!ok) continue;
    const near = borders.get(id)!;
    legs.push([reached.findLast((other) => near.has(other))!, id]);
    if (near.has(to)) legs.push([id, to]);
    reached.push(id);
  }
  return legs;
}

/** How many countries are still missing on the shortest way on. */
export const countriesLeft = (borders: Borders, journey: Journey): number =>
  stepsFrom(borders, journey.to).get(countryToShow(borders, journey))!;
