import { useOverlandResultsApi } from '../../data/overlandResultsContext';
import { useOwnBests } from '../useOwnBests';

/** The logged-in player's bests in Overland, one per length (ADR 0080). */
export const useOverlandBests = () => useOwnBests(useOverlandResultsApi());
