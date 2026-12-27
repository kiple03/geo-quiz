import { useCallback, useSyncExternalStore } from 'react';

/** A phone's width, as in the pages' own CSS. */
const NARROW = '(max-width: 37.5rem)';

// jsdom has no matchMedia: wide there.
const listFor = (query: string) =>
  typeof window.matchMedia === 'function' ? window.matchMedia(query) : null;

/**
 * Whether the page is a phone's width, for the few places where a phone has other parts or
 * another order, not only another look (that is CSS). Or whether another `max-width` query
 * matches, for a part that needs more room than that.
 */
export function useNarrow(query = NARROW): boolean {
  const subscribe = useCallback(
    (listener: () => void) => {
      const list = listFor(query);
      list?.addEventListener('change', listener);
      return () => list?.removeEventListener('change', listener);
    },
    [query],
  );
  return useSyncExternalStore(subscribe, () => listFor(query)?.matches ?? false);
}
