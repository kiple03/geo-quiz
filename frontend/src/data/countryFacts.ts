import { parseFacts, type CountryFacts } from './facts';
import { fetchJson } from './load';

/**
 * Loads what a country's page tells, one small file each. In the Daily voyage only once the
 * round is finished: asking for a country's file gives it away. Tests spy on it.
 */
export const factsLoader = {
  country: async (id: string): Promise<CountryFacts> =>
    parseFacts(await fetchJson(`facts/${encodeURIComponent(id)}.json`)),
};
