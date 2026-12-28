import type { FillBest } from '../../data/fillResults';
import { useFillResultsApi } from '../../data/fillResultsContext';
import { useOwnBests, type OwnBestsState } from '../useOwnBests';

/** The player's Fill the map bests, and whether asking for them is over. */
export type FillBestsState = OwnBestsState<FillBest>;

/** The logged-in player's Fill the map bests, one per region and hard setting (ADR 0047). */
export const useFillBests = (): FillBestsState => useOwnBests(useFillResultsApi());
