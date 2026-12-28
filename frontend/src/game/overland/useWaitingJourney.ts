import { useAuth } from '../../auth/authContext';
import type { Kept } from '../keptSlot';
import type { Journey } from './journey';
import { journeySlot } from './keptJourney';

/**
 * The journey this tab's player left unfinished, of any length; like `useWaitingRound`.
 * Undefined until it's known who plays, as it may be someone else's.
 */
export function useWaitingJourney(): Kept<Journey> | undefined {
  const { state: auth } = useAuth();
  if (auth.status === 'loading') return undefined;
  return journeySlot.waiting(auth.status === 'user' ? auth.user.username : undefined);
}
