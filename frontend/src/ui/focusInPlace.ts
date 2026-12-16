/**
 * Moves focus without the browser's jump (issue #95): focusing normally scrolls the
 * element to somewhere near the middle of the screen. Only an element that is really off
 * screen is then brought in, by as little as it takes.
 */
export function focusInPlace(element: HTMLElement | SVGElement | null) {
  if (!element) return;
  element.focus({ preventScroll: true });
  // jsdom has no scrollIntoView.
  element.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
}
