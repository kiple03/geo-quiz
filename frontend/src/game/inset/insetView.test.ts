import type { MapBounds } from '../../map/geometry';
import { restView, targetView, toInset } from './insetView';

const size = { width: 400, height: 300 };
const area: MapBounds = [
  [100, 100],
  [300, 200],
];

describe('restView', () => {
  it('fits the area into the inset, centred', () => {
    const view = restView(size, area);
    expect(view.k).toBe(2);
    expect(toInset(view, [100, 100])).toEqual([0, 50]);
    expect(toInset(view, [300, 200])).toEqual([400, 250]);
  });
});

describe('targetView', () => {
  it('centres the target and lets it fill less than half the inset', () => {
    const target: MapBounds = [
      [190, 140],
      [210, 150],
    ];
    const view = targetView(size, area, target);
    expect(toInset(view, [200, 145])).toEqual([200, 150]);
    // 20 map units wide at 45% of 400px.
    expect(view.k).toBeCloseTo(9);
  });

  it('shows a tiny country with its neighbours', () => {
    const view = targetView(size, area, [
      [200, 150],
      [200.1, 150.1],
    ]);
    // At least 25 map units across.
    expect(size.width / view.k).toBeCloseTo(25);
  });

  it('never zooms out past the area', () => {
    const view = targetView(size, area, [
      [0, 0],
      [1000, 500],
    ]);
    expect(view.k).toBe(restView(size, area).k);
  });
});
