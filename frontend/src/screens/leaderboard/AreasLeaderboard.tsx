import { useCallback } from 'react';
import { useSearchParams } from 'react-router';
import { useAuth } from '../../auth/authContext';
import { useAreaResultsApi } from '../../data/areaResultsContext';
import type { AreaCountry } from '../../data/areas';
import {
  AREAS_ID,
  AREAS_TITLE,
  AREA_COUNTRY_OPTIONS,
  AREA_WORDS,
  areaSearchFor,
  areaSettingsFromSearch,
} from '../../game/areas/areaGames';
import { gameOf } from '../../game/games';
import { pageTitle } from '../../ui/titles';
import { inBoardShape } from './fillBoardShape';
import GameBoards from './GameBoards';

/**
 * The one leaderboard of "States and counties" (ADR 0069),
 * `/leaderboard/states-and-counties?country=us`: each player's best map of a country, the most
 * counties or states first, then the fastest. The same page as the other games', without regions.
 */
function AreasLeaderboard() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { country } = areaSettingsFromSearch(searchParams);
  const { state } = useAuth();
  const username = state.status === 'user' ? state.user.username : null;
  const api = useAreaResultsApi();
  const load = useCallback(
    async () => ({ key: country, username, board: inBoardShape(await api.board(country)) }),
    [api, country, username],
  );
  const { label } = AREA_WORDS[country];
  // Fill the map is the only game ranked, and the default: only the country is in the URL.
  const search = (next: AreaCountry) => areaSearchFor({ country: next, game: 'fill' });
  return (
    <GameBoards
      game={gameOf('areas')}
      title={pageTitle('Leaderboard', AREAS_TITLE, label)}
      boardTitle={`${AREAS_TITLE}: ${label}`}
      choices={[
        {
          legend: 'Country',
          name: 'area-country',
          options: AREA_COUNTRY_OPTIONS,
          checked: country,
          onChoose: (value) => setSearchParams(search(value as AreaCountry), { replace: true }),
        },
      ]}
      loadBoard={state.status === 'loading' ? null : load}
      play={{ pathname: `/games/${AREAS_ID}`, search: search(country) }}
      playLabel={label}
    />
  );
}

export default AreasLeaderboard;
