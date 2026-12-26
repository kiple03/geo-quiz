import { useEffect, useState } from 'react';

/** Go on without the pictures if they take longer than this. */
export const PATIENCE_MS = 8000;

/** Kept, so the browser keeps them ready to draw. */
const ready = new Map<string, Promise<HTMLImageElement>>();

function load(url: string) {
  let promise = ready.get(url);
  if (!promise) {
    const image = new Image();
    image.src = url;
    promise = Promise.resolve(image.decode?.()).then(() => image);
    promise.catch(() => ready.delete(url));
    ready.set(url, promise);
  }
  return promise;
}

/** Resolves once the pictures can be drawn without a pause; a missing one doesn't matter. */
export function picturesReady(urls: readonly string[]): Promise<unknown> {
  const patience = new Promise((resolve) => setTimeout(resolve, PATIENCE_MS));
  return Promise.race([Promise.allSettled(urls.map(load)), patience]);
}

/** jsdom draws nothing: there is nothing to wait for. */
export const DRAWS = typeof IntersectionObserver !== 'undefined';

/**
 * Whether the pictures there were at first can be drawn, so that a part of the page appears whole.
 * Null: they aren't known yet. Once ready it stays so, whatever is shown next.
 */
export function usePicturesReady(urls: readonly string[] | null): boolean {
  const [ready, setReady] = useState(!DRAWS);
  const all = urls?.join(' ');
  useEffect(() => {
    if (ready || all === undefined) return;
    let current = true;
    void picturesReady(all.split(' ')).then(() => current && setReady(true));
    return () => {
      current = false;
    };
  }, [ready, all]);
  return ready;
}
