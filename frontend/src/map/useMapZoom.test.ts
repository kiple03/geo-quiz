import { visibleExtent } from './useMapZoom';

describe('visibleExtent', () => {
  it('is the viewBox in a box of its shape', () => {
    expect(visibleExtent({ width: 500, height: 250 }, 1000, 500)).toEqual([
      [0, 0],
      [1000, 500],
    ]);
  });

  it('shows more above and below in a taller box', () => {
    // 2 units per px: 400 px is 800 units high, 300 more than the map.
    expect(visibleExtent({ width: 500, height: 400 }, 1000, 500)).toEqual([
      [0, -150],
      [1000, 650],
    ]);
  });

  it('shows more on the left and right in a wider box', () => {
    expect(visibleExtent({ width: 750, height: 250 }, 1000, 500)).toEqual([
      [-250, 0],
      [1250, 500],
    ]);
  });

  it('is the viewBox while the size is unknown', () => {
    expect(visibleExtent({ width: 0, height: 0 }, 1000, 500)).toEqual([
      [0, 0],
      [1000, 500],
    ]);
  });
});
