import { renderHook } from '@testing-library/react';
import { zoomTransform } from 'd3-zoom';
import type { MapBounds } from './geometry';
import { useMapZoom, visibleExtent } from './useMapZoom';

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

describe('a map whose frame changes shape', () => {
  const REGION: MapBounds = [
    [400, 200],
    [500, 300],
  ];

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /** A map of 1000 by 500 units on the region, in a frame the test can reshape. */
  function renderMap() {
    let box = { width: 1000, height: 500 };
    let resized = () => {};
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resized = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const layer = svg.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'g'));
    svg.getBoundingClientRect = () => box as DOMRect;
    const { result } = renderHook(() =>
      useMapZoom({ current: svg }, { current: layer }, MAP_OPTIONS),
    );
    return {
      controls: result.current,
      view: () => zoomTransform(svg),
      reshape: (width: number, height: number) => {
        box = { width, height };
        resized();
      },
    };
  }
  const MAP_OPTIONS = { width: 1000, height: 500, initialView: 'home', home: REGION } as const;

  it('fits its region to the new frame', () => {
    const map = renderMap();
    expect(map.view().k).toBeCloseTo(5);
    // Half as wide: at zoom 1 the frame shows 1000 by 1000 units, so the region fits at 10.
    map.reshape(500, 500);
    expect(map.view().k).toBeCloseTo(10);
    map.reshape(1000, 500);
    expect(map.view().k).toBeCloseTo(5);
  });

  it("keeps the player's own zoom", () => {
    const map = renderMap();
    map.controls.zoomIn();
    map.controls.zoomIn();
    expect(map.view().k).toBeCloseTo(20);
    map.reshape(500, 500);
    expect(map.view().k).toBeCloseTo(20);
    map.controls.reset();
    expect(map.view().k).toBeCloseTo(10);
  });
});
