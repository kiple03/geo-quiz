import { act, render } from '@testing-library/react';
import { useLayoutEffect } from 'react';
import { saveMotionChoice } from '../../settings/motion';
import type { LandPath } from './land';
import type { PaperDone } from './paperWorker';
import { printPaper } from './paperPress';
import { usePaper } from './usePaper';

vi.mock('./paperPress', () => ({ canDrawPaper: () => true, printPaper: vi.fn() }));

const LAND: readonly LandPath[] = [];
const MAP = { key: 'world', around: 1000 } as const;
const SIZE = { width: 100, height: 60 };

function TestMap({ k, onWaited }: { k: number; onWaited?: (from: number) => void }) {
  const { underRef, overRef, paper } = usePaper(MAP, LAND, { onWaited });
  useLayoutEffect(() => paper.move({ x: 0, y: 0, k }, SIZE), [paper, k]);
  return (
    <div data-testid="map">
      <div ref={underRef} />
      <svg />
      <div ref={overRef} />
    </div>
  );
}

describe('a map before its first drawing', () => {
  // The worker's answers, given when a test calls them.
  let answers: ((done: PaperDone | null) => void)[] = [];
  const picture = () => ({ width: 1, height: 1, close: () => {} }) as ImageBitmap;
  const deliver = () =>
    act(async () => answers.shift()!({ id: 1, under: picture(), over: picture() }));
  const map = (screen: ReturnType<typeof render>) => screen.getByTestId('map');

  beforeEach(() => {
    saveMotionChoice('off');
    answers = [];
    vi.mocked(printPaper).mockImplementation(() => new Promise((answer) => answers.push(answer)));
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  });
  afterEach(() => vi.restoreAllMocks());

  it('waits for it, tells how long, and the next map goes on with it', async () => {
    const onWaited = vi.fn();
    const before = Date.now();
    const first = render(<TestMap k={0.1} onWaited={onWaited} />);
    expect(map(first)).toHaveAttribute('data-paper-waits');
    expect(onWaited).not.toHaveBeenCalled();

    await deliver();
    expect(map(first)).not.toHaveAttribute('data-paper-waits');
    expect(onWaited).toHaveBeenCalledOnce();
    expect(onWaited.mock.calls[0][0]).toBeGreaterThanOrEqual(before);
    // The first was just the view; one with room around it follows.
    expect(vi.mocked(printPaper).mock.calls.map(([area]) => area.bare)).toEqual([true, undefined]);
    await deliver();
    first.unmount();

    const next = render(<TestMap k={0.1} onWaited={onWaited} />);
    expect(map(next)).not.toHaveAttribute('data-paper-waits');
    expect(map(next).querySelectorAll('canvas')).toHaveLength(2);
    expect(onWaited).toHaveBeenCalledOnce();
    next.unmount();

    // Another view altogether: that drawing is no use there.
    const other = render(<TestMap k={5} />);
    expect(map(other)).toHaveAttribute('data-paper-waits');
    expect(map(other).querySelector('canvas')).toBeNull();
    // Without a drawing, the plain map after all.
    await act(async () => answers.at(-1)!(null));
    expect(map(other)).not.toHaveAttribute('data-paper-waits');
    // And it stays, also when it moves.
    other.rerender(<TestMap k={6} />);
    expect(map(other)).not.toHaveAttribute('data-paper-waits');
  });
});
