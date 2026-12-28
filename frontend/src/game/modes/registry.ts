import { roundsGames } from '../games';
import type { GameMode } from './types';

/** Every playable mode, in menu order. A new one is registered by its game in `games.ts`. */
export const gameModes: readonly GameMode[] = roundsGames.flatMap(({ modes }) => modes);

export function findGameMode(id: string | undefined): GameMode | undefined {
  return gameModes.find((mode) => mode.id === id);
}
