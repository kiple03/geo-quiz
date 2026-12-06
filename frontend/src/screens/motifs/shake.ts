import { motionEnabled } from '../../settings/motion';

/** A small shake of the card at a wrong password; nothing with animations off. */
export function shake(element: HTMLElement | null) {
  if (!element || !motionEnabled() || typeof element.animate !== 'function') return;
  element.animate(
    [
      { transform: 'none' },
      { transform: 'translateX(-6px)' },
      { transform: 'translateX(6px)' },
      { transform: 'translateX(-6px)' },
      { transform: 'translateX(6px)' },
      { transform: 'none' },
    ],
    { duration: 450 },
  );
}
