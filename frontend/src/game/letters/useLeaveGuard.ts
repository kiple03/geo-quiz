import { useCallback, useEffect, useEffectEvent, useRef } from 'react';
import { useNavigate } from 'react-router';
import { COLLECTION_PATH } from './letterGames';

/**
 * Asks before the player leaves the letter they are playing (ADR 0077), by a link on the page or the
 * browser's Back. The app has no data router, so React Router can't block a navigation: a link is
 * stopped before the router sees the click, and Back has an extra history entry to go to, a copy of
 * the page's own, which the router never hears of. It is there only while a letter is guarded.
 */

const FLAG = 'geoQuizGuard';

interface EntryState {
  key?: string;
  idx?: number;
  [FLAG]?: true;
}
const stateNow = () => history.state as EntryState | null;
const isGuard = (state: EntryState | null) => state?.[FLAG] === true;

const pushGuard = () => {
  if (!isGuard(stateNow())) history.pushState({ ...stateNow(), [FLAG]: true }, '');
};

/** Takes the extra entry away again, out of the router's sight, then goes on. */
function dropGuard(then?: () => void) {
  if (!isGuard(stateNow())) {
    then?.();
    return;
  }
  window.addEventListener(
    'popstate',
    (event) => {
      event.stopImmediatePropagation();
      then?.();
    },
    { capture: true, once: true },
  );
  history.back();
}

/** The link a click would follow on this site, unless it stays on the page or opens elsewhere. */
function linkOf(event: MouseEvent): HTMLAnchorElement | null {
  const plain =
    event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
  const link = (event.target as Element).closest?.<HTMLAnchorElement>('a[href]');
  if (!plain || !link || link.target === '_blank' || link.origin !== location.origin) return null;
  const here = link.pathname === location.pathname && link.search === location.search;
  return here ? null : link;
}

export function useLeaveGuard(active: boolean, onLeaving: () => void) {
  const navigate = useNavigate();
  /** The link that was clicked; null when it was Back. */
  const wanted = useRef<HTMLAnchorElement | null>(null);
  const letGo = useRef(false);
  const dropping = useRef<ReturnType<typeof setTimeout>>(undefined);
  const ask = useEffectEvent(onLeaving);

  useEffect(() => {
    if (!active) return;
    clearTimeout(dropping.current);
    letGo.current = false;
    pushGuard();
    const { key } = stateNow() ?? {};
    const onClick = (event: MouseEvent) => {
      const link = letGo.current ? null : linkOf(event);
      if (!link) return;
      event.preventDefault();
      event.stopPropagation();
      wanted.current = link;
      ask();
    };
    const onPop = (event: PopStateEvent) => {
      const state = event.state as EntryState | null;
      // Another page: Back once more, while asked.
      if (letGo.current || state?.key !== key) return;
      event.stopImmediatePropagation();
      if (isGuard(state)) return;
      wanted.current = null;
      ask();
    };
    document.addEventListener('click', onClick, true);
    window.addEventListener('popstate', onPop, true);
    return () => {
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('popstate', onPop, true);
      // Not at once: StrictMode takes the effect up again, and going back takes a moment.
      dropping.current = setTimeout(() => dropGuard());
    };
  }, [active]);

  /** They stay. */
  const stay = useCallback(() => pushGuard(), []);
  /** They go where they were going. */
  const leave = useCallback(() => {
    letGo.current = true;
    const link = wanted.current;
    if (!link) {
      if ((stateNow()?.idx ?? 0) > 0) history.back();
      else navigate(COLLECTION_PATH, { replace: true });
      return;
    }
    dropGuard(() => {
      // Clicked again, for what the link does besides; one in a menu that has closed is followed.
      if (link.isConnected) link.click();
      else navigate(link.pathname.replace(import.meta.env.BASE_URL, '/') + link.search);
    });
  }, [navigate]);
  /** They logged out: to the collection, without asking. */
  const leaveNow = useCallback(() => {
    letGo.current = true;
    dropGuard(() => navigate(COLLECTION_PATH, { replace: true }));
  }, [navigate]);
  return { stay, leave, leaveNow };
}
