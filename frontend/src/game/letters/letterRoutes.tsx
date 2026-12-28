import { useEffect, useState } from 'react';
import { loadLetterScreens, type LetterScreens } from './loadLetterScreens';

/** Kept once loaded, so that going from one to the other shows it at once. */
let loaded: LetterScreens | null = null;

/** A screen of A to Z, once its code is there. */
function LazyLetterScreen({ screen }: { screen: keyof LetterScreens }) {
  const [screens, setScreens] = useState(loaded);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (screens) return;
    let left = false;
    loadLetterScreens().then(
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
    const Screen = screens[screen];
    return <Screen />;
  }
  if (!failed) return <p role="status">Loading the letters…</p>;
  return (
    <div role="alert">
      <p>Could not load the letters.</p>
      {/* The whole page: after a deploy, one left open asks for a file that is gone. */}
      <button type="button" className="button" onClick={() => window.location.reload()}>
        Try again
      </button>
    </div>
  );
}

export const CollectionScreen = () => <LazyLetterScreen screen="Collection" />;
export const LetterScreen = () => <LazyLetterScreen screen="Letter" />;
