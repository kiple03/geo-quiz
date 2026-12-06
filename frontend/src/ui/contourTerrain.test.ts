import {
  CELL,
  SPOT_BAND,
  SPOT_WIDTH,
  THRESHOLDS,
  TILE,
  contourPath,
  gridLabels,
  hashSeed,
  spotHeights,
  terrainField,
  valueNoise,
} from './contourTerrain';

describe('contour terrain', () => {
  it('gives each page its own seed, the same every time', () => {
    expect(hashSeed('/scores')).toBe(hashSeed('/scores'));
    expect(hashSeed('/scores')).not.toBe(hashSeed('/account'));
    expect(hashSeed('/leaderboard/map-click')).not.toBe(hashSeed('/leaderboard/capital'));
  });

  it('makes the same smooth noise for the same seed, roughly 0 to 1', () => {
    const a = valueNoise(42);
    const b = valueNoise(42);
    const other = valueNoise(43);
    const points = Array.from({ length: 50 }, (_, i) => [i * 0.37, i * 0.71] as const);
    for (const [x, y] of points) {
      expect(a(x, y)).toBe(b(x, y));
      expect(a(x, y)).toBeGreaterThanOrEqual(0);
      expect(a(x, y)).toBeLessThanOrEqual(1);
    }
    expect(points.some(([x, y]) => a(x, y) !== other(x, y))).toBe(true);
    // Smooth: a small step moves it a little.
    expect(Math.abs(a(3, 3) - a(3.01, 3))).toBeLessThan(0.02);
  });

  it('builds a field one point per cell, with a cell to spare round the edge', () => {
    const field = terrainField(1, 400, 0, 160);
    expect(field.columns).toBe(400 / CELL + 3);
    expect(field.rows).toBe(160 / CELL + 3);
    expect(field.values).toHaveLength(field.columns * field.rows);
  });

  it('builds strips of a page that meet without a seam', () => {
    const whole = terrainField(1, 80, 0, TILE * 2);
    const lower = terrainField(1, 80, TILE, TILE);
    const row = TILE / CELL;
    expect(lower.values.slice(0, lower.columns)).toEqual(
      whole.values.slice(row * whole.columns, (row + 1) * whole.columns),
    );
  });

  it('draws lines from 0.20 to 0.90', () => {
    expect(THRESHOLDS[0]).toBe(0.2);
    expect(THRESHOLDS.at(-1)).toBe(0.9);
    expect(THRESHOLDS).toHaveLength(15);
  });

  it('puts one spot height per band down the page, in the margins only', () => {
    const lanes = [
      { from: 0, to: 120 },
      { from: 900, to: 1000 },
    ];
    const tall = spotHeights(5, 4800, lanes);
    expect(tall.length).toBeGreaterThanOrEqual(4800 / SPOT_BAND - 1);
    expect(tall.length).toBeLessThanOrEqual(4800 / SPOT_BAND);
    for (const { x, y, metres } of tall) {
      const inLane = lanes.some((l) => x >= l.from && x + SPOT_WIDTH - 8 <= l.to);
      expect(inLane).toBe(true);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(4800);
      expect(metres).toBeGreaterThanOrEqual(200);
      expect(metres).toBeLessThanOrEqual(1700);
    }
  });

  it('keeps the spot heights it has when the page grows', () => {
    const lanes = [{ from: 0, to: 120 }];
    // Not a whole number of bands, so a band size taken from the height would show.
    const short = spotHeights(5, 1100, lanes);
    const grown = spotHeights(5, 2400, lanes);
    expect(grown.slice(0, short.length)).toEqual(short);
    expect(grown.length).toBeGreaterThan(short.length);
  });

  it('puts no spot heights where the margins are too narrow', () => {
    expect(
      spotHeights(5, 800, [
        { from: 0, to: 16 },
        { from: 304, to: 320 },
      ]),
    ).toEqual([]);
  });

  it('letters six square columns (four on a phone) and numbers the rows down the page', () => {
    const wide = gridLabels(1200, 900);
    expect(wide.columns.map((c) => c.label)).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
    expect(wide.columns[0].x).toBe(100);
    expect(wide.rows.map((r) => r.label)).toEqual(['1', '2', '3', '4', '5']);
    expect(wide.rows[1].y).toBe(300);
    expect(gridLabels(320, 600).columns).toHaveLength(4);
  });

  it('writes a contour as a path, scaled to pixels and shifted back by one cell, with its longest ring', () => {
    const square = [
      [1, 1],
      [3, 1],
      [3, 3],
      [1, 3],
      [1, 1],
    ];
    const small = [
      [5, 5],
      [6, 5],
      [6, 6],
      [5, 5],
    ];
    expect(contourPath([[square], [small]])).toEqual({
      d:
        `M0 0L${2 * CELL} 0L${2 * CELL} ${2 * CELL}L0 ${2 * CELL}L0 0Z` +
        `M${4 * CELL} ${4 * CELL}L${5 * CELL} ${4 * CELL}L${5 * CELL} ${5 * CELL}L${4 * CELL} ${4 * CELL}Z`,
      longest: 8 * CELL,
    });
  });
});
