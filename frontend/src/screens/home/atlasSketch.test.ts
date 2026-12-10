import worldRaw from '../../../public/data/world.topo.json?raw';
import countriesRaw from '../../../public/data/countries.json?raw';
import { parseCountries, parseWorld } from '../../data/validate';
import { CAPITAL_PLATE, countryAlone, countryCloseUp, type Box } from './atlasSketch';
import { TILE_SAMPLES } from './tileSamples';

// The real map: a close-up depends on its shapes.
const world = parseWorld(JSON.parse(worldRaw));
const BOX: Box = [
  [30, 30],
  [370, 330],
];

describe('atlasSketch (ADR 0024)', () => {
  it('centres a close-up on the country', () => {
    const view = countryCloseUp(world, 'POL', [
      [0, 0],
      [240, 120],
    ]);
    const [x, y] = view!.projection([19, 52])!;
    expect(Math.abs(x - 120)).toBeLessThan(25);
    expect(Math.abs(y - 60)).toBeLessThan(25);
    expect(countryCloseUp(world, 'NOPE', BOX)).toBeNull();
  });

  it("draws each Capitals tile's capital inside the picture, on the country's drawn part", () => {
    const countries = parseCountries(JSON.parse(countriesRaw));
    const [[left, top], [right, bottom]] = CAPITAL_PLATE;
    for (const [choice, { capital }] of Object.entries(TILE_SAMPLES)) {
      const position = countries.find((c) => c.id === capital)?.capitalPositions[0];
      const at = position && countryAlone(world, capital, CAPITAL_PLATE)?.(position);
      expect(at, choice).toBeTruthy();
      const [x, y] = at!;
      expect(x, choice).toBeGreaterThanOrEqual(left);
      expect(x, choice).toBeLessThanOrEqual(right);
      expect(y, choice).toBeGreaterThanOrEqual(top);
      expect(y, choice).toBeLessThanOrEqual(bottom);
    }
  });
});
