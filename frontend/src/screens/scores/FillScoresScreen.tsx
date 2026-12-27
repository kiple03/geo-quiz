import { useCallback } from 'react';
import { fillBestFor, type FillBest } from '../../data/fillResults';
import { useFillResultsApi } from '../../data/fillResultsContext';
import { FILL_ID, FILL_TITLE } from '../../game/fill/fillSettings';
import { REGIONS, findRegionByName } from '../../game/regions';
import GameScoresPage from './GameScoresPage';

const ROWS = [
  { region: null, label: 'Whole world', narrow: 'World' },
  ...REGIONS.map((region) => ({ region: region.name, label: region.label, narrow: undefined })),
];

const areaText = (region: string | null) =>
  region === null ? 'Whole world' : (findRegionByName(region)?.label ?? region);

const SHEET = {
  label: `${FILL_TITLE}: best map per region, normal and hard`,
  rowHeading: 'Region',
  rows: ROWS,
  columns: ['Normal', 'Hard'],
  bestOf(bests: readonly FillBest[], row: number, column: number) {
    const best = fillBestFor(bests, ROWS[row].region, column === 1)?.best;
    return best && { ...best, score: best.found };
  },
};

/**
 * Fill the map's scores (`/scores/fill-the-map`, ADR 0047): the best game for each region (down),
 * normal and hard (across), then the games.
 */
function FillScoresScreen() {
  const api = useFillResultsApi();
  const loadBests = useCallback(() => api.bests(), [api]);
  const loadGames = useCallback(
    async (before?: string) => {
      const { results, next } = await api.listMine(before === undefined ? undefined : { before });
      const games = results.map(({ found, region, hard, ...game }) => ({
        ...game,
        score: found,
        label: `${areaText(region)}${hard ? ' · Hard' : ''}`,
      }));
      return { games, next };
    },
    [api],
  );
  return (
    <GameScoresPage
      id={FILL_ID}
      title={FILL_TITLE}
      loadBests={loadBests}
      loadGames={loadGames}
      lede="Your best map for each region, normal and hard."
      noun="map"
      gamesHeading="Maps"
      gameHeading="Map"
      scoreHeading="Found"
      sheet={SHEET}
    />
  );
}

export default FillScoresScreen;
