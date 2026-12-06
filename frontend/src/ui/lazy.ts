/**
 * Loads something once, on first use (e.g. a chunk with `import()`), and keeps it. A
 * failed load isn't kept: the next call tries again (a chunk can fail once, e.g. a tab
 * left open over a deploy).
 */
export function loadOnce<T>(load: () => Promise<T>): () => Promise<T> {
  let promise: Promise<T> | null = null;
  return () => {
    promise ??= load().catch((error: unknown) => {
      promise = null;
      throw error;
    });
    return promise;
  };
}
