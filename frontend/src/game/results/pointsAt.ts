import type { PointerEvent } from 'react';

/** Whether a pointer can point at something: a finger doesn't, it taps or scrolls the page. */
export const pointsAt = (event: PointerEvent) => event.pointerType !== 'touch';
