import { useEffect, useState, type RefObject } from 'react';

/**
 * The phone layouts (FillScreen.css), upright and held sideways: the field on top, the header
 * hidden while the keyboard is open. Sideways only for fingers: a laptop's window may be made
 * as low, and has no keyboard to make room for.
 */
const PHONE = '(max-width: 760px), (max-height: 500px) and (pointer: coarse)';

/**
 * A phone's keyboard: tells whether it is open, and sets what is left above it on `section`, for
 * the layout while typing (Fill the map, Overland).
 */
export function useTypingRoom(section: RefObject<HTMLElement | null>): boolean {
  const [keyboard, setKeyboard] = useState(false);
  useEffect(() => {
    const viewport = window.visualViewport;
    const element = section.current;
    if (!viewport || !element) return;
    // The screen's full height at this width (a turned phone starts again).
    let tallest = { width: viewport.width, height: viewport.height };
    const measure = () => {
      element.style.setProperty('--fill-room', `${viewport.height}px`);
      // Where the visible part starts: Safari moves it down the page as the keyboard opens.
      element.style.setProperty('--fill-top', `${viewport.offsetTop}px`);
      if (viewport.width !== tallest.width) tallest = { width: viewport.width, height: 0 };
      tallest.height = Math.max(tallest.height, viewport.height);
      // The keyboard is open when it takes a good part of the screen. The field may have the
      // focus with it closed (a phone doesn't open it for focus the page gives, or it was put
      // away): then the page keeps its usual layout.
      setKeyboard(
        window.matchMedia?.(PHONE).matches === true && viewport.height < tallest.height * 0.8,
      );
    };
    measure();
    viewport.addEventListener('resize', measure);
    viewport.addEventListener('scroll', measure);
    return () => {
      viewport.removeEventListener('resize', measure);
      viewport.removeEventListener('scroll', measure);
    };
  }, [section]);
  return keyboard;
}
