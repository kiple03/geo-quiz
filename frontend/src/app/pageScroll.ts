import { useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router';

/** Where each visited page (its history entry) was scrolled to, kept for this tab. */
const STORAGE_KEY = 'geo-quiz:scroll';
/** How long a page gets to grow back to the height it had (its data may still load), ms. */
const RESTORE_MS = 3000;
/** Any of these is the player moving the page: don't move it any more. */
const PLAYER_EVENTS = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

export function scrollToTop() {
  scrollToY(0);
}

// Not window.scrollTo: jsdom doesn't have it.
function scrollToY(y: number) {
  (document.scrollingElement ?? document.documentElement).scrollTop = y;
}

function currentY(): number {
  return (document.scrollingElement ?? document.documentElement).scrollTop;
}

function readPositions(): Map<string, number> {
  try {
    const kept: unknown = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '[]');
    return new Map(Array.isArray(kept) ? (kept as [string, number][]) : []);
  } catch {
    return new Map();
  }
}

function writePositions(positions: ReadonlyMap<string, number>) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify([...positions].slice(-50)));
  } catch {
    // Storage is full or blocked: a reload then starts at the top.
  }
}

/**
 * A history entry's name in the kept positions. The first page of every visit has the key
 * "default", so its path is added.
 */
const entryOf = (key: string, pathname: string) =>
  key === 'default' ? `default ${pathname}` : key;

/** Whether the browser itself opened this page anew (a link, the address bar). */
export function freshVisit(): boolean {
  const [entry] = performance.getEntriesByType?.('navigation') ?? [];
  return (entry as PerformanceNavigationTiming | undefined)?.type === 'navigate';
}

/** The first part of a path, e.g. "games" for "/games/map-click". */
const section = (pathname: string) => pathname.split('/')[1];

/**
 * Scrolls like a site of separate pages (issue #95, ADR 0036): a link opens its page at
 * the top; back, forward and a reload put the page where it was. A setting kept in the URL
 * (a chip: it replaces the entry, within the same part of the site) leaves the page alone.
 * A round always opens at the top: its entry may hold the position of finished results,
 * where a new round now starts, or the same results again, which open on the score (ADR 0052).
 * React Router's own ScrollRestoration needs a data router, which this app doesn't use.
 */
export function usePageScroll() {
  const { key: locationKey, pathname } = useLocation();
  const key = entryOf(locationKey, pathname);
  const type = useNavigationType();
  const page = useRef<{ key: string; section: string } | null>(null);
  const positions = useRef<Map<string, number> | null>(null);

  useEffect(() => {
    const before = history.scrollRestoration;
    history.scrollRestoration = 'manual'; // the browser's own would fight this one
    const note = () => {
      if (!page.current || !positions.current) return;
      // Last in the map: the most recent entries are the ones kept.
      positions.current.delete(page.current.key);
      positions.current.set(page.current.key, currentY());
    };
    const save = () => {
      note();
      if (positions.current) writePositions(positions.current);
    };
    window.addEventListener('scroll', note, { passive: true });
    window.addEventListener('pagehide', save);
    return () => {
      history.scrollRestoration = before;
      window.removeEventListener('scroll', note);
      window.removeEventListener('pagehide', save);
    };
  }, []);

  // A layout effect: the new page is never painted at the old page's position.
  useLayoutEffect(() => {
    positions.current ??= readPositions();
    const previous = page.current;
    page.current = { key, section: section(pathname) };
    // StrictMode runs effects twice; restoring (below) starts again, as its cleanup ran.
    if (previous?.key === key && type !== 'POP') return;

    // The first page is a POP too: a fresh visit starts at the top, a reload doesn't.
    if (!previous && freshVisit()) {
      scrollToTop();
      positions.current.delete(key);
    } else if (type === 'POP') {
      const isRound = section(pathname) === 'play';
      return restore(isRound ? 0 : (positions.current.get(key) ?? 0));
    } else if (type === 'PUSH' || previous?.section !== section(pathname)) scrollToTop();
    else positions.current.set(key, currentY());
  }, [key, pathname, type]);
}

/** Scrolls to `y`, again as the page grows, until it is there or the player moves it. */
function restore(y: number): (() => void) | undefined {
  scrollToY(y);
  if (y === 0 || currentY() >= y - 1 || typeof ResizeObserver !== 'function') return undefined;
  const observer = new ResizeObserver(() => {
    scrollToY(y);
    if (currentY() >= y - 1) stop();
  });
  const timer = setTimeout(() => stop(), RESTORE_MS);
  const stop = () => {
    clearTimeout(timer);
    observer.disconnect();
    for (const event of PLAYER_EVENTS) window.removeEventListener(event, stop, true);
  };
  for (const event of PLAYER_EVENTS) window.addEventListener(event, stop, true);
  observer.observe(document.body);
  return stop;
}
