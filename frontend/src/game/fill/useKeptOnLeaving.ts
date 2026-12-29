import { useEffect, useEffectEvent } from 'react';

/**
 * For a game with a clock that runs on (Fill the map, Overland): calls `keep` when the player
 * leaves: another page, a reload, the tab hidden (in case it is discarded). Hiding isn't leaving:
 * the clock goes on (ADR 0029). `comeBack` is for the page left for another site and shown again
 * as it was (the browser's back/forward cache), with when it was left: that time doesn't count.
 */
export function useKeptOnLeaving(keep: () => void, comeBack: (leftAt: number) => void) {
  const onKeep = useEffectEvent(keep);
  const onComeBack = useEffectEvent(comeBack);
  useEffect(() => {
    let leftAt: number | undefined;
    const onHide = () => {
      leftAt = Date.now();
      onKeep();
    };
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted && leftAt !== undefined) onComeBack(leftAt);
      leftAt = undefined;
    };
    const onVisibility = () => document.visibilityState === 'hidden' && onKeep();
    window.addEventListener('pagehide', onHide);
    window.addEventListener('pageshow', onShow);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', onHide);
      window.removeEventListener('pageshow', onShow);
      document.removeEventListener('visibilitychange', onVisibility);
      onKeep();
    };
  }, []);
}
