import { MAP_HEIGHT, MAP_WIDTH, type MapShape } from '../geometry';
import { landOf } from './land';
import { SEA_NAMES, letterSea } from './seaNames';
import { covers, inPixels, placeSheet, sheetFor } from './sheet';
import { blurred, clouds, distances, seaGlow } from './soften';

const size = { width: 1000, height: 700 };

describe('the sheet a view is drawn on', () => {
  it('covers a whole-world view wherever it is dragged sideways', () => {
    const view = { x: 0, y: 0, k: 1 };
    const sheet = sheetFor(view, size, 1);
    for (const x of [-2750, -999, -500, -1, 0, 1, 499, 1234]) {
      expect(covers(sheet, { ...view, x }, size)).toBe(true);
    }
  });

  it('has room around a zoomed view, but not all the way', () => {
    const view = { x: -4000, y: -2000, k: 10 };
    const sheet = sheetFor(view, size, 1);
    expect(covers(sheet, { ...view, x: -4400, y: -1700 }, size)).toBe(true);
    expect(covers(sheet, { ...view, x: -4600 }, size)).toBe(false);
    expect(covers(sheet, { ...view, x: -200, y: -100, k: 1 }, size)).toBe(false);
  });

  it('is in its place under the view it was drawn for, also scaled', () => {
    const view = { x: -4000, y: -2000, k: 10 };
    const sheet = sheetFor(view, size, 1);
    expect(placeSheet(sheet, view, size)).toEqual({ x: -500, y: -350, scale: 1 });
    const closer = { x: -8500, y: -4350, k: 20 };
    const placed = placeSheet(sheet, closer, size);
    expect(placed.scale).toBe(2);
    expect(placed.x).toBeCloseTo(closer.x + sheet.left * 20);
  });

  it('goes no further north and south than the map', () => {
    const top = sheetFor({ x: 0, y: 0, k: 2 }, size, 1);
    expect(top.top).toBeCloseTo(0);
    const bottom = sheetFor({ x: 0, y: size.height - 2 * MAP_HEIGHT, k: 2 }, size, 1);
    expect(bottom.top + bottom.height / 2).toBeCloseTo(MAP_HEIGHT, 0);
  });

  it('stays within the pixels a phone can spare, on any screen', () => {
    const sheet = sheetFor({ x: 0, y: 0, k: 3.8 }, { width: 3800, height: 2000 }, 3);
    expect(sheet.width * sheet.height * sheet.density ** 2).toBeLessThanOrEqual(8e6 + 1);
    expect(sheet.width).toBeGreaterThanOrEqual(3800);
  });

  it('takes the zoom in screen px, from the corner of the box', () => {
    const transform = { x: 10, y: 20, k: 2 } as Parameters<typeof inPixels>[0]['transform'];
    const { view, size } = inPixels({
      transform,
      extent: [
        [0, -100],
        [MAP_WIDTH, 800],
      ],
      pixelsPerUnit: 0.5,
      k: 2,
      homeK: 1,
      deepest: false,
    });
    expect(view).toEqual({ x: 5, y: 60, k: 1 });
    expect(size).toEqual({ width: 500, height: 450 });
  });
});

describe('the land the coast is drawn from', () => {
  const shape = (id: string, coast?: string) =>
    ({
      id,
      d: `M${id}`,
      coast,
      bounds: [
        [0, 0],
        [1, 1],
      ],
    }) as MapShape;
  const shapes = [shape('A'), shape('B'), shape('ATA', 'Mcoast')];

  it('is the same list while no detail shows', () => {
    expect(landOf(shapes)).toBe(landOf(shapes, new Map()));
    expect(landOf(shapes).map((l) => l.coast)).toEqual([undefined, undefined, 'Mcoast']);
  });

  it('follows the detail, with a cut country in two parts', () => {
    const detail = new Map([
      ['A', { fill: 'Mfine', coast: null, clip: null }],
      ['B', { fill: 'Mpieces', coast: 'Mlines', clip: 'Mcells' }],
    ]);
    expect(landOf(shapes, detail).slice(0, 3)).toEqual([
      { d: 'Mfine' },
      { d: 'MB', coast: undefined, clip: 'Mcells' },
      { d: 'Mpieces' },
    ]);
  });
});

describe('soft edges', () => {
  it('measures the way to the nearest land', () => {
    const land = new Array(25).fill(0);
    land[12] = 1; // the middle of 5 × 5
    const d = distances(land, 5, 5);
    expect(d[12]).toBe(0);
    expect(d[10]).toBe(2);
    expect(d[0]).toBeCloseTo(2 * Math.SQRT2);
    expect(d[24]).toBeCloseTo(2 * Math.SQRT2);
  });

  it('blurs evenly, and leaves an even picture alone', () => {
    const even = blurred(new Float32Array(100).fill(1), 10, 10, 1.3);
    expect(Math.min(...even)).toBeCloseTo(1);
    const dot = new Float32Array(21 * 21);
    dot[10 * 21 + 10] = 1;
    const soft = blurred(dot, 21, 21, 1.3);
    expect(soft.reduce((a, b) => a + b)).toBeCloseTo(1);
    expect(soft[10 * 21 + 8]).toBeCloseTo(soft[8 * 21 + 10]);
    expect(soft[10 * 21 + 10]).toBeGreaterThan(soft[10 * 21 + 11]);
  });

  it('fades the glow out to sea', () => {
    const glow = [0, 0.3, 0.6, 1, 1.3, 1.4, 9].map(seaGlow);
    expect(glow).toEqual([...glow].sort((a, b) => b - a));
    expect(glow.at(-1)).toBe(0);
  });

  it('makes clouds that join on all sides', () => {
    const size = 90;
    const noise = clouds(size);
    const step = (a: number, b: number) => Math.abs(noise[a] - noise[b]);
    let seam = 0;
    let inside = 0;
    for (let i = 0; i < size; i++) {
      seam = Math.max(seam, step(i * size, i * size + size - 1), step(i, (size - 1) * size + i));
      inside = Math.max(
        inside,
        step(i * size + 44, i * size + 45),
        step(44 * size + i, 45 * size + i),
      );
    }
    expect(seam).toBeLessThan(inside * 2);
  });
});

describe('the names on the sea', () => {
  const lettered = (k: number) =>
    [
      ...letterSea(
        { left: 0, top: 0, width: MAP_WIDTH * k, height: MAP_HEIGHT * k, k, density: 1 },
        false,
      ).children,
    ].map((el) => el.textContent);

  it('are the oceans on a whole map, and seas further in', () => {
    expect(lettered(1)).toContain('Pacific\nOcean');
    expect(lettered(1)).not.toContain('North Sea');
    expect(lettered(3)).toContain('North Sea');
  });

  it('never have a country in them', async () => {
    const { default: countries } = await import('../../../public/data/countries.json');
    const names = (countries as { name: string }[]).map((c) => c.name.toLowerCase());
    for (const { text } of SEA_NAMES) {
      const words = text.toLowerCase().split(/\s+/);
      expect(names.filter((name) => words.includes(name))).toEqual([]);
    }
  });
});
