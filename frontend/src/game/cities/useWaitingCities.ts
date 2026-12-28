import { useAuth } from '../../auth/authContext';
import { waitingCities, type KeptCities } from './keptCities';

/**
 * The round of Find the city this tab's player left unfinished, with any settings; like
 * `useWaitingRound`. Undefined until it's known who plays, as it may be someone else's.
 */
export function useWaitingCities(): KeptCities | undefined {
  const { state: auth } = useAuth();
  if (auth.status === 'loading') return undefined;
  return waitingCities(auth.status === 'user' ? auth.user.username : undefined);
}
