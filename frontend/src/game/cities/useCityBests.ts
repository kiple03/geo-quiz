import { useCityResultsApi } from '../../data/cityResultsContext';
import { useOwnBests } from '../useOwnBests';

/** The logged-in player's bests in Find the city, one per region and level (ADR 0078). */
export const useCityBests = () => useOwnBests(useCityResultsApi());
