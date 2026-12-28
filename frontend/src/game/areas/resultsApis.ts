import type { AreaCountry } from '../../data/areas';
import type { AreaResultsApi, SavedArea } from '../../data/areaResults';
import type { FillResultsApi, SavedFill } from '../../data/fillResults';
import type { LeaderboardsApi } from '../../data/leaderboards';
import type { RoundsApi, SavedRound } from '../../data/rounds';
import { areaOfMode, findModeId } from './areaGames';

/**
 * The rounds' and Fill the map's own pages save and read through these (ADR 0069), so they play
 * counties and states as they are while the results go to a table of their own.
 */
const notHere = () => Promise.reject(new Error('Not for counties and states.'));

const asRound = ({ country, id, score, total, startedAt, ...rest }: SavedArea): SavedRound => ({
  id,
  modeId: findModeId(country),
  method: 'click',
  regions: [],
  territories: false,
  score,
  total,
  startedAt,
  finishedAt: rest.finishedAt,
  durationMs: rest.durationMs,
  savedAt: rest.savedAt,
});

export const areaRoundsApi = (api: AreaResultsApi): RoundsApi => ({
  async save(id, result) {
    const country = areaOfMode(result.config.modeId);
    if (!country) return notHere();
    const { result: saved, place } = await api.saveFind(id, country, result);
    return {
      round: asRound(saved),
      place: place && { region: null, ...place },
      globe: null,
    };
  },
  listMine: notHere,
  async bests() {
    const bests = await api.bests();
    return bests
      .filter(({ game }) => game === 'find')
      .map(({ played, full, best }) => {
        const round = asRound(best);
        const { modeId, method, regions, territories } = round;
        return { modeId, method, regions, territories, played, perfect: full, best: round };
      });
  },
});

/** The place a round nobody saved would have, for its results. */
export const areaPlacesApi = (api: AreaResultsApi): LeaderboardsApi => ({
  boards: notHere,
  board: notHere,
  ranks: notHere,
  wouldRank(modeId, _method, _region, round) {
    const country = areaOfMode(modeId);
    return country ? api.wouldRank(country, 'find', round) : notHere();
  },
});

const asFill = ({ id, score, total, durationMs, ...rest }: SavedArea): SavedFill => ({
  id,
  region: null,
  hard: false,
  found: score,
  total,
  durationMs,
  startedAt: rest.startedAt,
  finishedAt: rest.finishedAt,
  savedAt: rest.savedAt,
});

export const areaFillApi = (api: AreaResultsApi, country: AreaCountry): FillResultsApi => ({
  async save(id, game) {
    return { result: asFill(await api.saveFill(id, country, game)), place: null };
  },
  listMine: notHere,
  async bests() {
    const bests = await api.bests();
    return bests
      .filter((best) => best.game === 'fill' && best.country === country)
      .map(({ played, full, best }) => ({
        region: null,
        hard: false,
        played,
        full,
        best: asFill(best),
      }));
  },
  // Maps of counties and states are on no leaderboard (ADR 0075).
  board: notHere,
  ranks: notHere,
  wouldRank: (_, { found, durationMs }) =>
    api.wouldRank(country, 'fill', { score: found, durationMs }),
});
