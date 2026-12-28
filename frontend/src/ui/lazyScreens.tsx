import { useEffect, useState, type ComponentType } from 'react';

type Screens = Readonly<Record<string, ComponentType>>;

/**
 * Screens whose code is only loaded when one of them opens, so who doesn't open them doesn't
 * download it. `load` is a `loadOnce`, which a link can call ahead of time.
 *
 * @param what what is said to be loading, e.g. "the cities"
 * @returns a function that gives the component for one of the screens
 */
export function lazyScreens<S extends Screens>(load: () => Promise<S>, what: string) {
  /** Kept once loaded, so that going from one screen to another shows it at once. */
  let loaded: S | null = null;

  return function lazyScreen(name: keyof S): ComponentType {
    return function LazyScreen() {
      const [screens, setScreens] = useState(loaded);
      const [failed, setFailed] = useState(false);

      useEffect(() => {
        if (screens) return;
        let left = false;
        load().then(
          (all) => {
            loaded = all;
            if (!left) setScreens(all);
          },
          () => {
            if (!left) setFailed(true);
          },
        );
        return () => {
          left = true;
        };
      }, [screens]);

      if (screens) {
        const Screen: ComponentType = screens[name];
        return <Screen />;
      }
      if (!failed) return <p role="status">Loading {what}…</p>;
      return (
        <div role="alert">
          <p>Could not load {what}.</p>
          {/* The whole page: after a deploy, one left open asks for a file that is gone. */}
          <button type="button" className="button" onClick={() => window.location.reload()}>
            Try again
          </button>
        </div>
      );
    };
  };
}
