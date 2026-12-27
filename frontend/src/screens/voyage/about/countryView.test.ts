import {
  MAP_HEIGHT,
  MAP_WIDTH,
  countryView,
  mainPart,
  neighbourLabels,
  sizeOver,
  type Land,
} from './countryView';

/** A square of `size` degrees with its south-west corner there. */
const square = (lon: number, lat: number, size: number): Land => [
  [
    [lon, lat],
    [lon, lat + size],
    [lon + size, lat + size],
    [lon + size, lat],
    [lon, lat],
  ],
];

describe('mainPart', () => {
  it('takes in what lies near, and leaves out an island an ocean away', () => {
    const [home, near, far] = [square(0, 40, 5), square(6, 40, 1), square(-60, 4, 3)];
    expect(mainPart([home, near, far], [2, 42]).lands).toEqual([home, near]);
  });

  it('has the capital’s part, also when that is the smaller one', () => {
    const [large, small] = [square(10, 0, 3), square(4, 2, 1)];
    expect(mainPart([large, small], [4.5, 2.5]).lands).toEqual([large, small]);
    // Too far apart for one picture.
    const away = square(60, 0, 1);
    expect(mainPart([large, away], [60.5, 0.5]).lands).toEqual([away]);
  });
});

describe('countryView', () => {
  it.each([
    ['at the equator', 30, 0, 6],
    ['far north', 20, 75, 6],
    ['across 180°', 177, -20, 6],
    ['very small', 7.4, 43.7, 0.01],
  ])('has a country %s in the middle, all of it in the frame', (_, lon, lat, size) => {
    const land = square(lon, lat, size);
    const view = countryView([land], undefined);
    const points = land[0].map((position) => view.place(position));
    for (const [x, y] of points) {
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(MAP_WIDTH);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(MAP_HEIGHT);
    }
    const [x, y] = view.place([lon + size / 2, lat + size / 2]);
    expect(x).toBeCloseTo(MAP_WIDTH / 2, -1);
    expect(y).toBeCloseTo(MAP_HEIGHT / 2, -1);
  });

  it('names the land beside it, but never over the capital’s name', () => {
    const view = countryView([square(0, 0, 4)], undefined);
    const east = { name: 'East', lands: [square(4, 0, 4)] };
    const [label] = neighbourLabels(view, [square(0, 0, 4)], [east], []);
    expect(label.text).toBe('East');
    expect(label.x).toBeGreaterThan(view.place([4, 2])[0]);
    const everywhere = [{ x: 320, y: 220, halfWidth: 400 }];
    const moved = neighbourLabels(view, [square(0, 0, 4)], [east], everywhere);
    expect(moved.every(({ y }) => Math.abs(y - 6 - 220) > 30)).toBe(true);
    expect(view.near([square(80, 0, 4)])).toEqual([]);
    // On the other side of the globe it lies all round the picture.
    expect(view.near([square(-190, -10, 24)])).toEqual([]);
  });
});

it('lays one country over another at the same scale', () => {
  const width = (path: string) => {
    const xs = [...path.matchAll(/([-\d.]+) [-\d.]+/g)].map(([, x]) => Number(x));
    return Math.max(...xs) - Math.min(...xs);
  };
  const over = sizeOver({ lands: [square(100, 0, 2)] }, { lands: [square(0, 0, 8)] });
  expect(width(over?.back ?? '') / width(over?.front ?? '')).toBeCloseTo(4, 0);
  const scattered = { lands: [square(0, 0, 2), square(40, 0, 2)] };
  expect(sizeOver(scattered, { lands: [square(0, 0, 8)] })).toBeNull();
});
