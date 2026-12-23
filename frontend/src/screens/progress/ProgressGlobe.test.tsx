import { act, render } from '@testing-library/react';
import { useState } from 'react';
import { fixtureCountries, fixtureWorld } from '../../test/fixtures';
import ProgressGlobe from './ProgressGlobe';

// jsdom has no WebGL: the losses of a stand-in are all this needs.
vi.mock('./globe/renderer', () => ({
  GlobeRenderer: class {
    canvas = document.createElement('canvas');
    remove() {
      this.canvas.remove();
    }
  },
}));

const onFailed = vi.fn();
const onLost = vi.fn();

/** Starts the globe again as `useGlobePaint` does. */
function Globe() {
  const [attempt, setAttempt] = useState(0);
  return (
    <ProgressGlobe
      world={fixtureWorld}
      countries={fixtureCountries}
      paint={null}
      plain={false}
      onFailed={onFailed}
      onLost={() => {
        onLost();
        setAttempt((n) => n + 1);
      }}
      attempt={attempt}
      capitals={false}
      picked={null}
      onPick={() => {}}
    />
  );
}

const lose = () =>
  act(() => {
    document.querySelector('.progress-globe canvas')!.dispatchEvent(new Event('webglcontextlost'));
  });

const hide = (hidden: boolean) => {
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(hidden);
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
};

beforeEach(() => {
  onFailed.mockClear();
  onLost.mockClear();
});

afterEach(() => vi.restoreAllMocks());

describe('ProgressGlobe (ADR 0059)', () => {
  it('starts again when the browser takes it away, but gives up when that goes on', () => {
    render(<Globe />);
    lose();
    lose();
    expect(onLost).toHaveBeenCalledTimes(2);
    expect(onFailed).not.toHaveBeenCalled();
    lose();
    expect(onLost).toHaveBeenCalledTimes(2);
    expect(onFailed).toHaveBeenCalledOnce();
  });

  it('starts again however often it was taken from a page in the background', () => {
    render(<Globe />);
    for (let i = 1; i <= 4; i++) {
      hide(true);
      lose();
      expect(onLost).toHaveBeenCalledTimes(i - 1);
      hide(false);
      expect(onLost).toHaveBeenCalledTimes(i);
    }
    expect(onFailed).not.toHaveBeenCalled();
  });
});
