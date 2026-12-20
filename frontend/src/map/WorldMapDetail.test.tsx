import { render } from '@testing-library/react';
import { fixtureWorld } from '../test/fixtures';
import type { CountryDetail } from './detail';
import { useMapDetail } from './useMapDetail';
import WorldMap, { type MapHighlight } from './WorldMap';

// jsdom has no layout, so the hook never shows detail there: give the map some.
vi.mock('./useMapDetail');

const cut: CountryDetail = { fill: 'M1,1L2,1L2,2Z', coast: 'M1,1L2,1', clip: 'M0,0H9V9Z' };
const show = (detail: ReadonlyMap<string, CountryDetail>) =>
  vi.mocked(useMapDetail).mockReturnValue({
    detail,
    onZoom: vi.fn(),
    onZoomStart: vi.fn(),
    onZoomEnd: vi.fn(),
  });
const map = (highlights: Record<string, MapHighlight> = {}) => (
  <WorldMap world={fixtureWorld} clickableIds={new Set(['AAA', 'BBB'])} highlights={highlights} />
);
const piece = () => document.querySelector('path.map-detail-piece[data-id="AAA"]');
const coast = () => document.querySelector('path.map-detail-coast');

describe('WorldMap with detail', () => {
  it("draws a cut country's pieces without an outline, its coast over them", () => {
    show(new Map([['AAA', cut]]));
    render(map());
    expect(piece()).toHaveAttribute('d', cut.fill);
    expect(coast()).toHaveAttribute('d', cut.coast);
  });

  it('never hides a country with detail, which may have islands far from its shape', () => {
    show(new Map());
    const { rerender } = render(map());
    const shape = () => document.querySelector('path[data-id="AAA"]')!;
    const before = shape();
    expect(before).toHaveAttribute('data-cull', 'AAA');
    // Out of view (cull.ts does this outside React).
    before.setAttribute('display', 'none');

    show(new Map([['AAA', { fill: 'M1,1L2,1L2,2Z', coast: '', clip: null }]]));
    rerender(map());
    expect(shape()).not.toBe(before);
    expect(shape()).not.toHaveAttribute('display');
    expect(shape()).not.toHaveAttribute('data-cull');
  });

  it('inks the answer in once: not again on detail that comes after it', () => {
    show(new Map());
    const { rerender } = render(map());
    rerender(map({ AAA: 'correct' }));
    show(new Map([['AAA', cut]]));
    rerender(map({ AAA: 'correct' }));
    expect(piece()).toHaveClass('world-map__late');
    expect(coast()).toHaveClass('world-map__late');
  });

  it('inks the answer in on detail that was there before it', () => {
    show(new Map([['AAA', cut]]));
    const { rerender } = render(map());
    rerender(map({ AAA: 'correct' }));
    expect(coast()).not.toHaveClass('world-map__late');
  });
});
