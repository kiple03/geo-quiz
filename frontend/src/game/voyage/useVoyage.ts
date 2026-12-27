import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../auth/authContext';
import type { Voyage } from '../../data/voyage';
import { useVoyageApi } from '../../data/voyageContext';
import { loadVoyage } from './loadVoyage';

export type VoyageState =
  | { status: 'loading' }
  | { status: 'ready'; voyage: Voyage }
  /** The site has no voyage today. */
  | { status: 'none' }
  | { status: 'error' };

const LOADING: VoyageState = { status: 'loading' };

/** The player's voyage today, asked for once it is known who plays. */
export function useVoyage(): VoyageState {
  const api = useVoyageApi();
  const { state: auth, sessionExpired } = useAuth();
  const waiting = auth.status === 'loading';
  const username = auth.status === 'user' ? auth.user.username : undefined;
  const asking = waiting ? null : (username ?? '');
  const [answer, setAnswer] = useState<{ to: string; state: VoyageState }>();
  /** Whose voyage is there: it isn't loaded again when only `sessionExpired` is a new function. */
  const had = useRef<string>(undefined);
  useEffect(() => {
    if (asking === null || had.current === asking) return;
    let current = true;
    const show = (state: VoyageState) => current && setAnswer({ to: asking, state });
    loadVoyage(api, username).then(
      (voyage) => {
        if (current) had.current = asking;
        show(voyage ? { status: 'ready', voyage } : { status: 'none' });
        const expired = username !== undefined && voyage?.arrival?.board.some(({ guest }) => guest);
        if (current && expired) sessionExpired();
      },
      () => {
        if (current) had.current = undefined;
        show({ status: 'error' });
      },
    );
    return () => {
      current = false;
    };
  }, [api, asking, username, sessionExpired]);
  return answer?.to === asking ? answer.state : LOADING;
}
