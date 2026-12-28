import type { JourneyLength } from '../../data/overlandResults';
import { keptSlot } from '../keptSlot';
import { isBegun, isOver, type Journey } from './journey';

/** The journey of Overland kept in the tab (ADR 0080), its clock stopped where it was. */
export const journeySlot = keptSlot<Journey>({
  key: 'geo-quiz.journey',
  version: 1,
  reads: (journey) => Array.isArray(journey?.named),
  isBegun,
  isOver,
});

/** A finished journey to save after a login, of this length. */
export function finishedJourney(length: JourneyLength, player: string) {
  const kept = journeySlot.finished(player);
  return kept?.round.length === length ? kept : undefined;
}
