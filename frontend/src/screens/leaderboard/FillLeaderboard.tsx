import { useCallback } from 'react';
import { useSearchParams } from 'react-router';
import { useAuth } from '../../auth/authContext';
import { useFillResultsApi } from '../../data/fillResultsContext';
import type { FillSettings } from '../../game/fill/fillGame';
import {
  FILL_ID,
  FILL_TITLE,
  fillSearchFor,
  fillSettingsFromSearch,
  fillTitleParts,
} from '../../game/fill/fillSettings';
import { fillTile } from '../../game/modes/tiles';
import { pageTitle } from '../../ui/titles';
import { regionsText } from '../scores/scoresLinks';
import { inBoardShape } from './fillBoardShape';
import GameBoards from './GameBoards';

const MAPS = [
  { value: 'normal', label: 'Normal' },
  { value: 'hard', label: 'Hard' },
] as const;

/** Loads the board, and the player's rank on every region's. */
function useLoaders(region: string | null, hard: boolean, username: string | null) {
  const api = useFillResultsApi();
  const loadBoard = useCallback(async () => {
    const board = inBoardShape(await api.board({ region, hard }));
    return { key: JSON.stringify([region, hard]), username, board };
  }, [api, region, hard, username]);
  const loadRanks = useCallback(
    // `username`: another player has other ranks.
    () => (username === null ? Promise.resolve([]) : api.ranks(hard)),
    [api, hard, username],
  );
  return { loadBoard, loadRanks };
}

/**
 * Fill the map's boards (ADR 0054), `/leaderboard/fill-the-map?region=europe&map=hard`: each
 * player's best map of the whole world or a region, normal or hard, the most countries first,
 * then the fastest. The same page as the other games' (ADR 0063).
 */
function FillLeaderboard() {
  const [searchParams, setSearchParams] = useSearchParams();
  const settings = fillSettingsFromSearch(searchParams);
  const { region, hard } = settings;
  const { state } = useAuth();
  const username = state.status === 'user' ? state.user.username : null;

  const { loadBoard, loadRanks } = useLoaders(region, hard, username);

  const show = (next: Partial<FillSettings>) =>
    setSearchParams(fillSearchFor({ ...settings, ...next }), { replace: true });
  const map = hard ? 'hard' : 'normal';
  return (
    <GameBoards
      tile={fillTile}
      title={pageTitle('Leaderboard', ...fillTitleParts(settings))}
      boardTitle={`${FILL_TITLE}, ${map}: ${regionsText(region === null ? [] : [region])}`}
      choices={[
        {
          legend: 'Map',
          name: 'map',
          options: MAPS,
          checked: map,
          onChoose: (value) => show({ hard: value === 'hard' }),
        },
      ]}
      region={region}
      onRegion={(regions) => show({ region: regions[0] ?? null })}
      loadBoard={state.status === 'loading' ? null : loadBoard}
      loadRanks={username === null ? null : loadRanks}
      play={{ pathname: `/games/${FILL_ID}`, search: fillSearchFor(settings) }}
    />
  );
}

export default FillLeaderboard;
