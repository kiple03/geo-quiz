import type { JourneyLength, JourneyScore } from '../../data/overlandResults';
import { playingMs, type FillClock } from '../fill/fillGame';

/** A journey of Overland (ADR 0080) as it is kept in the tab. What naming a country does is in `routes`. */

/** A country the player named. */
export interface Named {
  id: string;
  /** Whether it bordered the route then: a wrong one counts, but isn't on it. */
  ok: boolean;
}

export interface Journey {
  length: JourneyLength;
  from: string;
  to: string;
  /** How many countries a perfect route has between the ends. Never shown before the end. */
  perfect: number;
  named: readonly Named[];
  /** Runs from the moment the journey shows, or planning the route first would be free. */
  clock: FillClock;
  end?: 'arrived' | 'gave-up';
}

/** The ends, and every country named that is on the route. */
export const reachedOf = ({ from, to, named }: Journey): ReadonlySet<string> =>
  new Set([from, to, ...named.filter(({ ok }) => ok).map(({ id }) => id)]);

export const isBegun = (journey: Journey) => journey.named.length > 0;

export const isOver = (journey: Journey) => journey.end !== undefined;

/** Ends the journey: the clock stops. */
export const endJourney = (
  journey: Journey,
  end: NonNullable<Journey['end']>,
  now: number,
): Journey => ({
  ...journey,
  end,
  clock: { kind: 'stopped', ms: Math.max(1, Math.round(playingMs(journey, now))) },
});

/**
 * How many countries were travelled through more than a perfect route has, detours too. One that
 * didn't border was never travelled through, so it costs a country but doesn't count here.
 */
export const longerThanPerfect = ({ named, perfect }: Journey): number =>
  named.filter(({ ok }) => ok).length - perfect;

/** The score of a journey that arrived. */
export const scoreOf = (journey: Journey): JourneyScore => ({
  extra: journey.named.length - journey.perfect,
  durationMs: playingMs(journey, 0),
});
