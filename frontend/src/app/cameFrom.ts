import { createContext, useContext, useEffect, useState } from 'react';
import { useLocation, useNavigationType } from 'react-router';

/** The page a page was opened from: the history entry just before it. */
export interface CameFrom {
  /** Its entry's `location.key`. */
  key: string;
  pathname: string;
  search: string;
}

const STORAGE_KEY = 'geo-quiz.cameFrom';

function readAll(): Map<string, CameFrom> {
  try {
    const kept: unknown = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '[]');
    return new Map(Array.isArray(kept) ? (kept as [string, CameFrom][]) : []);
  } catch {
    return new Map();
  }
}

/**
 * Follows which page each history entry was opened from (ADR 0052), kept in the tab for
 * Back and a reload. `AppShell` calls it once and passes the answer on in `CameFromContext`,
 * so no link has to carry it. A setting changed in the URL (it replaces the entry) keeps
 * it. Undefined for a page opened directly.
 */
export function useTrackCameFrom(): CameFrom | undefined {
  const { key, pathname, search } = useLocation();
  const type = useNavigationType();
  const [page, setPage] = useState(() => ({
    here: { key, pathname, search },
    from: readAll().get(key),
  }));
  let { from } = page;
  if (page.here.key !== key) {
    if (type === 'PUSH') from = page.here;
    else if (type === 'POP') from = readAll().get(key);
    setPage({ here: { key, pathname, search }, from });
  }

  useEffect(() => {
    if (!from) return;
    const all = readAll();
    // Last in the map: the most recent entries are the ones kept.
    all.delete(key);
    all.set(key, from);
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify([...all].slice(-50)));
    } catch {
      // Storage is full or blocked: after a reload the back line leads to the parent page.
    }
  }, [key, from]);
  return from;
}

export const CameFromContext = createContext<CameFrom | undefined>(undefined);

export const useCameFrom = () => useContext(CameFromContext);
