import { useAuth } from '../../auth/authContext';
import { useGameData } from '../../data/gameDataContext';
import { canGoOnWithFill, type FillGame } from './fillGame';
import { waitingFill } from './keptGame';

/**
 * The map this tab's player left unfinished, with any settings, for the strip, the home tile
 * and the start screen; like `useWaitingRound`. Undefined until it's known who plays, as it may
 * be someone else's, and for one that can't be gone on with any more.
 */
export function useWaitingFill(): FillGame | undefined {
  const { state: auth } = useAuth();
  const data = useGameData();
  if (auth.status === 'loading') return undefined;
  const game = waitingFill(auth.status === 'user' ? auth.user.username : undefined);
  // A country's counties or states are only loaded on their own page, which checks it.
  if (
    game &&
    !game.country &&
    data.status === 'ready' &&
    !canGoOnWithFill(game, data.data.countries)
  ) {
    return undefined;
  }
  return game;
}
