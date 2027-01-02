import { renderHook } from '@testing-library/react';
import { zoomIdentity, zoomTransform } from 'd3-zoom';
import type { MapBounds } from './geometry';
import { keepWheel, nextQuestionView, useMapZoom, visibleExtent } from './useMapZoom';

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

describe('the view for the next question (ADR 0062)', () => {
  const FRAME: MapBounds = [
    [0, 0],
    [1000, 500],
  ];
  const at = (x: number, y: number, k: number) =>
    zoomIdentity.translate(500, 250).scale(k).translate(-x, -y);
  const next = (last: typeof zoomIdentity, home: typeof zoomIdentity, roams = false) => {
    const view = nextQuestionView(last, home, FRAME, 1000, roams);
    const [x, y] = view.invert([500, 250]);
    return { x, y, k: view.k };
  };

  it('zooms out to 1.5 times the home view, round the same place', () => {
    expect(next(at(900, 240, 12), zoomIdentity)).toEqual({ x: 900, y: 240, k: 1.5 });
  });

  it('stays put when the player hardly zoomed in', () => {
    expect(next(at(500, 260, 1.2), zoomIdentity)).toEqual({ x: 500, y: 260, k: 1.2 });
  });

  it('goes home from a view further out', () => {
    expect(next(zoomIdentity, at(300, 200, 4))).toEqual({ x: 300, y: 200, k: 4 });
  });

  it("stays within what a region's home view shows", () => {
    // Home shows 175–425 by 137.5–262.5; at zoom 6 the view is 166.7 by 83.3 units.
    const { x, y, k } = next(at(700, 100, 20), at(300, 200, 4));
    expect(k).toBe(6);
    expect(x).toBeCloseTo(425 - 500 / 6);
    expect(y).toBeCloseTo(137.5 + 250 / 6);
  });

  it('stays where the player dragged a map that starts on a part of the world', () => {
    const home = at(300, 200, 4);
    expect(next(at(700, 260, 4), home, true)).toEqual({ x: 700, y: 200, k: 4 });
    expect(next(at(700, 200, 20), home, true)).toEqual({ x: 700, y: 200, k: 6 });
    // Zoomed out to look round: as close as at the start, but there.
    expect(next(at(700, 200, 1), home, true)).toEqual({ x: 700, y: 200, k: 4 });
  });

  it("finds the region on whichever copy of the map it's on", () => {
    expect(next(at(1310, 200, 20), at(300, 200, 4)).x).toBeCloseTo(310);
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
    let box = new DOMRect(0, 0, 1000, 500);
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
    svg.getBoundingClientRect = () => box;
    const { result } = renderHook(() =>
      useMapZoom({ current: svg }, { current: layer }, MAP_OPTIONS),
    );
    return {
      controls: result.current,
      view: () => zoomTransform(svg),
      /** The map point in the middle of the view, counted on over the copies of the map. */
      middle: () => zoomTransform(svg).invertX(500),
      /** The x of the drawn layer's transform. */
      drawnAt: () => Number(/translate\((-?[\d.]+)/.exec(layer.getAttribute('transform')!)![1]),
      reshape: (width: number, height: number) => {
        box = new DOMRect(0, 0, width, height);
        resized();
      },
      /** Another size that the observer hasn't told about yet. */
      resizeUnseen: (width: number, height: number) => {
        box = new DOMRect(0, 0, width, height);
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

  it('keeps what was brought into view there, as close as it was', () => {
    const map = renderMap();
    map.controls.reveal([
      [480, 285],
      [490, 295],
    ]);
    // Lower, as over a phone's keyboard, and wide enough for the same scale.
    map.reshape(1000, 250);
    map.reshape(1000, 500);
    expect(map.view().k).toBeCloseTo(5);
    map.controls.reset();
    map.reshape(500, 500);
    expect(map.view().k).toBeCloseTo(10);
  });

  it('brings something into view at the size the frame has by then', () => {
    const map = renderMap();
    map.reshape(1000, 200);
    map.resizeUnseen(500, 500);
    // 200 units wide, 300 with the space around it, of the 1000 that the frame shows at zoom 1.
    map.controls.reveal([
      [500, 250],
      [700, 270],
    ]);
    expect(map.view().k).toBeCloseTo(1000 / 300);
  });

  it('keeps clear of the cards over it', () => {
    const card = document.body.appendChild(document.createElement('p'));
    card.dataset.overMap = 'top';
    card.getBoundingClientRect = () => new DOMRect(10, 0, 980, 100);
    const map = renderMap();
    // 100 by 100 units in the 400 px that are left, its middle at 300 px.
    expect(map.view().k).toBeCloseTo(4);
    expect(map.view().apply([450, 250])[1]).toBeCloseTo(300);
    // In the frame, but under the card.
    map.controls.reveal([
      [445, 180],
      [455, 190],
    ]);
    expect(map.view().applyY(180)).toBeGreaterThan(100);
    card.remove();
  });

  it('never shows more than one world across', () => {
    const map = renderMap();
    map.reshape(2000, 500);
    for (let i = 0; i < 8; i++) map.controls.zoomOut();
    // At zoom 1 this frame would show 2000 units.
    expect(map.view().k).toBeCloseTo(2);
  });

  it("goes the short way over the map's cut, and is drawn on its first copies", () => {
    const map = renderMap();
    const box = (x: number): MapBounds => [
      [x, 220],
      [x + 10, 230],
    ];
    map.controls.reveal(box(880));
    const before = map.middle();
    map.controls.reveal(box(60));
    // On to the next copy, not back across the whole map.
    expect(map.middle() - before).toBeCloseTo(180);
    map.controls.reveal(box(880));
    expect(map.middle()).toBeCloseTo(before);

    for (let x = 0; x < 5000; x += 400) map.controls.reveal(box(x % 1000));
    expect(map.middle()).toBeGreaterThan(3000);
    const drawn = -map.drawnAt() / map.view().k;
    expect(drawn).toBeGreaterThanOrEqual(0);
    expect(drawn).toBeLessThan(1100);
  });
});

describe('the wheel over a map', () => {
  it('never zooms the page, nor scrolls it while zooming in', () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const letGo = keepWheel(svg);
    /** Whether the map took the event from the browser. */
    const taken = (init: WheelEventInit) =>
      !svg.dispatchEvent(new WheelEvent('wheel', { cancelable: true, ...init }));
    expect(taken({ deltaY: -5, ctrlKey: true })).toBe(true); // a trackpad's pinch
    expect(taken({ deltaY: 5, ctrlKey: true })).toBe(true);
    expect(taken({ deltaY: -100 })).toBe(true);
    expect(taken({ deltaY: 100 })).toBe(false);
    letGo();
    expect(taken({ deltaY: -100 })).toBe(false);
  });
});
