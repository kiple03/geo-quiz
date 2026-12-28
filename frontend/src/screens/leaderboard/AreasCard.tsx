import { useCallback, useState } from 'react';
import { useAreaResultsApi } from '../../data/areaResultsContext';
import type { AreaCountry } from '../../data/areas';
import {
  areaBoardLink,
  areaGameLabel,
  AREAS_ID,
  AREA_COUNTRY_OPTIONS,
  areaSearchFor,
} from '../../game/areas/areaGames';
import { gameOf } from '../../game/games';
import type { OwnCardProps } from '../gameParts';
import type { CardBoard } from './boardsLinks';
import DrawnChoice from './DrawnChoice';
import { cardOf } from './fillBoardShape';
import GameCard from './GameCard';
import { useLoad } from './useLoad';

/**
 * The card of "States and counties" (ADR 0069), under "Other modes": the one game with a single
 * leaderboard, finding (ADR 0075), with the country chosen on the card.
 */
function AreasCard({ username, waiting }: OwnCardProps) {
  const api = useAreaResultsApi();
  const [country, setCountry] = useState<AreaCountry>('no');
  const load = useCallback(
    async (): Promise<{ username: string | null; card: CardBoard }> => ({
      username,
      card: cardOf(await api.board(country), username),
    }),
    [api, country, username],
  );
  const { result, last } = useLoad(waiting ? null : load);
  // The other country's stays until this one's is here, so nothing jumps.
  const shown =
    result ?? (last?.status === 'ready' && last.value.username === username ? last : null);
  return (
    <GameCard
      game={gameOf('areas')}
      seed={9}
      ranked={areaGameLabel(country, 'find')}
      board={shown === null ? undefined : shown.status === 'ready' ? shown.value.card : null}
      username={username}
      to={areaBoardLink(country)}
      more="Whole list"
      play={{
        pathname: `/games/${AREAS_ID}`,
        search: areaSearchFor({ country }),
      }}
    >
      <DrawnChoice
        legend="Country"
        name="area-country"
        options={AREA_COUNTRY_OPTIONS}
        checked={country}
        onChoose={(value) => setCountry(value as AreaCountry)}
      />
    </GameCard>
  );
}

export default AreasCard;
