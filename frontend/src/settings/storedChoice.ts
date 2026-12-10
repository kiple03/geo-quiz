/**
 * One of the player's settings (ADR 0018, 0020, 0026): a choice from a fixed list, kept
 * in this browser's localStorage so it works without an account. Where storage is
 * blocked (or full), the choice is kept for the rest of the visit only. Another open tab
 * follows a change. The default is never stored, so it is what an empty storage means.
 */
export interface StoredChoice<T extends string> {
  read(): T;
  save(choice: T): void;
  /** Calls `listener` after every change, here or in another tab. */
  subscribe(listener: () => void): () => void;
  /** Follows changes made in other tabs (call once at startup; returns a stop). */
  listenToOtherTabs(): () => void;
}

export function storedChoice<T extends string>(
  key: string,
  choices: readonly T[],
  fallback: T,
  /** Runs on every change before the listeners, e.g. to set an attribute on <html>. */
  onChange?: () => void,
): StoredChoice<T> {
  const listeners = new Set<() => void>();
  // The last choice made in this visit, for when localStorage can't be used (blocked,
  // or full: then it may still hold an older choice).
  let choiceThisVisit = fallback;
  let storageFailed = false;

  const isChoice = (value: unknown): value is T => choices.includes(value as T);

  function read(): T {
    if (storageFailed) return choiceThisVisit;
    try {
      const stored = localStorage.getItem(key);
      return isChoice(stored) ? stored : fallback;
    } catch {
      // Storage blocked (e.g. site data turned off): the choice made in this visit.
      return choiceThisVisit;
    }
  }

  function notify() {
    onChange?.();
    for (const listener of listeners) listener();
  }

  function save(choice: T) {
    choiceThisVisit = choice;
    try {
      if (choice === fallback) localStorage.removeItem(key);
      else localStorage.setItem(key, choice);
      storageFailed = false;
    } catch {
      // read() now gives choiceThisVisit.
      storageFailed = true;
    }
    notify();
  }

  function onStorage(event: StorageEvent) {
    if (event.key !== key && event.key !== null) return;
    // Another tab could write it, so storage holds the newest choice again.
    storageFailed = false;
    notify();
  }

  return {
    read,
    save,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    listenToOtherTabs() {
      window.addEventListener('storage', onStorage);
      return () => window.removeEventListener('storage', onStorage);
    },
  };
}
