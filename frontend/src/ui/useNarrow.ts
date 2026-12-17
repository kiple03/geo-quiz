import { useSyncExternalStore } from 'react';

/** A phone's width, as in the pages' own CSS. */
const NARROW = '(max-width: 37.5rem)';

// jsdom has no matchMedia: wide there.
const query = () => (typeof window.matchMedia === 'function' ? window.matchMedia(NARROW) : null);

function subscribe(listener: () => void) {
  const narrow = query();
  narrow?.addEventListener('change', listener);
  return () => narrow?.removeEventListener('change', listener);
}

/**
 * Whether the page is a phone's width, for the few places where a phone has other parts or
 * another order, not only another look (that is CSS).
 */
export function useNarrow(): boolean {
  return useSyncExternalStore(subscribe, () => query()?.matches ?? false);
}
