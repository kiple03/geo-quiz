import type { KeyboardEvent } from 'react';

/**
 * For a button whose place or meaning changes as it is pressed: a held Enter clicks it again and
 * again, and would skip what came up.
 */
export function ignoreHeldEnter(event: KeyboardEvent) {
  if (event.key === 'Enter' && event.repeat) event.preventDefault();
}
