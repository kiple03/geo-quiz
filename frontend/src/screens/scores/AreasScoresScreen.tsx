import { useCallback } from 'react';
import { AREA_COUNTRIES } from '../../data/areas';
import { areaBestFor, type AreaBest } from '../../data/areaResults';
import { useAreaResultsApi } from '../../data/areaResultsContext';
import {
  AREAS_ID,
  AREAS_TITLE,
  AREA_GAME_IDS,
  AREA_WORDS,
  areaGameText,
} from '../../game/areas/areaGames';
import GameScoresPage from './GameScoresPage';

const SHEET = {
  label: `${AREAS_TITLE}: best game per country`,
  rowHeading: 'Country',
  rows: AREA_COUNTRIES.map((country) => ({ label: AREA_WORDS[country].label })),
  columns: ['Find the county or state', 'Fill the map'],
  bestOf: (bests: readonly AreaBest[], row: number, column: number) =>
    areaBestFor(bests, AREA_COUNTRIES[row], AREA_GAME_IDS[column])?.best,
};

/**
 * The scores of "States and counties" (`/scores/states-and-counties`, ADR 0069): the best for
 * each country (down) and game (across), then the games.
 */
function AreasScoresScreen() {
  const api = useAreaResultsApi();
  const loadBests = useCallback(() => api.bests(), [api]);
  const loadGames = useCallback(
    async (before?: string) => {
      const { results, next } = await api.listMine(before === undefined ? undefined : { before });
      return { games: results.map((game) => ({ ...game, label: areaGameText(game) })), next };
    },
    [api],
  );
  return (
    <GameScoresPage
      id={AREAS_ID}
      title={AREAS_TITLE}
      loadBests={loadBests}
      loadGames={loadGames}
      lede="Your best for each country."
      noun="game"
      gamesHeading="Games"
      gameHeading="Game"
      scoreHeading="Score"
      sheet={SHEET}
    />
  );
}

export default AreasScoresScreen;
