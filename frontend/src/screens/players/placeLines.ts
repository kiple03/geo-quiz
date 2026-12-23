import type { PlayerPage } from '../../data/players';
import { FILL_ID, FILL_TITLE, fillBoardLink } from '../../game/fill/fillSettings';
import { findGameMode, gameModes } from '../../game/modes/registry';
import { ANSWER_METHOD_LABELS, defaultAnswerMethod, leaderboardLink } from '../../game/settings';
import { regionsText } from '../scores/scoresLinks';

/** One of a player's places, as their page lists it. */
export interface PlaceLine {
  key: string;
  rank: number;
  players: number;
  title: string;
  /** Which board of the game: "Europe", "Whole world, typing", "Asia, hard". */
  board: string;
  to: { pathname: string; search: string };
}

const inRegion = (region: string | null) => (region === null ? [] : [region]);

/**
 * A player's places, the best first: by rank, then the board with the most players, then in the
 * games' own order. The answer method is only named when it isn't the game's usual one.
 */
export function placeLines({
  places,
  fillPlaces,
}: Pick<PlayerPage, 'places' | 'fillPlaces'>): PlaceLine[] {
  const lines = places.flatMap(({ modeId, method, region, rank, players }) => {
    const mode = findGameMode(modeId);
    const to = leaderboardLink(modeId, method, inRegion(region));
    if (!mode || !to) return [];
    const usual = method === defaultAnswerMethod(modeId);
    const how = usual ? '' : `, ${ANSWER_METHOD_LABELS[method].toLowerCase()}`;
    const board = `${regionsText(inRegion(region))}${how}`;
    return [{ key: `${modeId} ${board}`, rank, players, title: mode.title, board, to, modeId }];
  });
  const maps = fillPlaces.map(({ region, hard, rank, players }) => {
    const board = `${regionsText(inRegion(region))}${hard ? ', hard' : ''}`;
    const to = fillBoardLink({ region, hard });
    return {
      key: `${FILL_ID} ${board}`,
      rank,
      players,
      title: FILL_TITLE,
      board,
      to,
      modeId: FILL_ID,
    };
  });
  const order = [...gameModes.map((mode) => mode.id), FILL_ID];
  return [...lines, ...maps]
    .sort(
      (a, b) =>
        a.rank - b.rank ||
        b.players - a.players ||
        order.indexOf(a.modeId) - order.indexOf(b.modeId) ||
        a.board.localeCompare(b.board),
    )
    .map(({ key, rank, players, title, board, to }) => ({ key, rank, players, title, board, to }));
}
