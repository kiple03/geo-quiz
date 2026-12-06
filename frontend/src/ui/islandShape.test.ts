import { contours } from 'd3-contour';
import { COAST, COLUMNS, ROWS, TINTS, islandField, islandKey, islandShape } from './islandShape';

const NAMES = Array.from({ length: 300 }, (_, i) => `player-${i}`);

describe('islandField', () => {
  it('gives the same island for the same name, ignoring case and spaces round it', () => {
    expect(islandField(' Ann ')).toEqual(islandField('ann'));
    expect(islandKey(' Ann ')).toBe('ann');
  });

  it('gives different names different islands', () => {
    expect(islandField('ann').values).not.toEqual(islandField('bo').values);
  });

  it('picks one of the four tints, and uses all of them', () => {
    const tints = new Set(NAMES.map((name) => islandField(name).tint));
    expect([...tints].sort()).toEqual([...TINTS].sort());
  });

  it('always has land, and never lets the coast run off the field', () => {
    for (const name of NAMES) {
      const { values, peak } = islandField(name);
      expect(peak.value).toBeGreaterThanOrEqual(0.55);
      for (let x = 0; x < COLUMNS; x++) {
        expect(values[x]).toBeLessThan(COAST);
        expect(values[(ROWS - 1) * COLUMNS + x]).toBeLessThan(COAST);
      }
      for (let y = 0; y < ROWS; y++) {
        expect(values[y * COLUMNS]).toBeLessThan(COAST);
        expect(values[y * COLUMNS + COLUMNS - 1]).toBeLessThan(COAST);
      }
    }
  });
});

describe('islandShape', () => {
  it('draws a coast, contour lines, sea lines and a fitted mark', () => {
    const shape = islandShape(contours, 'ann');
    expect(shape.coast.d).toMatch(/^M[\d.]+ [\d.]+L/);
    expect(shape.coast.longest).toBeGreaterThan(0);
    expect(shape.levels).toHaveLength(4);
    expect(shape.sea).toHaveLength(3);
    expect(shape.mark.d).toMatch(/Z$/);
    // The mark's own outline only: one ring, so no lakes or islets in it.
    expect(shape.mark.d.match(/M/g)).toHaveLength(1);
    const [, , width, height] = shape.mark.viewBox.split(' ').map(Number);
    expect(width).toBeGreaterThan(0);
    expect(height).toBeGreaterThan(0);
    expect(shape.tint).toBe(islandField('ann').tint);
  });

  it('is the same for the same name', () => {
    expect(islandShape(contours, 'Ann')).toEqual(islandShape(contours, 'ann'));
  });
});
