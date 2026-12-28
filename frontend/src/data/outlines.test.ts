import countriesRaw from '../../public/data/countries.json?raw';
import shapesRaw from '../../public/data/outlines/shapes.json?raw';
import tilesRaw from '../../public/data/outlines/tiles.json?raw';
import { TILE_SAMPLES } from '../screens/home/tileSamples';
import { REGIONS } from '../game/regions';
import { hasOutline, NO_OUTLINE, parseOutlines, TILE_OUTLINES } from './outlines';
import { parseCountries } from './validate';

// Tests the generated files in public/data/outlines/ (see data/README.md).
const countries = parseCountries(JSON.parse(countriesRaw));
const outlines = parseOutlines(JSON.parse(shapesRaw));

describe('the outlines', () => {
  it('has every place but those left out on purpose, of the countries only Nauru', () => {
    expect([...outlines.keys()].sort()).toEqual(
      countries
        .map(({ id }) => id)
        .filter(hasOutline)
        .sort(),
    );
    const leftOut = countries.filter((c) => c.isCountry && NO_OUTLINE.has(c.id));
    expect(leftOut.map(({ name }) => name)).toEqual(['Nauru']);
  });

  it('draws every shape as large, whatever the size of the country', () => {
    for (const [id, { width, height }] of outlines) {
      expect(Math.max(width, height), id).toBe(1000);
    }
  });

  it("has each region's shape for the home tile, of a country in it", () => {
    expect([...parseOutlines(JSON.parse(tilesRaw)).keys()]).toEqual([...TILE_OUTLINES]);
    for (const { slug, name } of REGIONS) {
      const { outline } = TILE_SAMPLES[slug];
      expect(countries.find(({ id }) => id === outline)?.region).toBe(name);
    }
  });

  it('refuses a file that is not right', () => {
    expect(() => parseOutlines([])).toThrow('expected an object');
    expect(() => parseOutlines({ AAA: { width: 0, height: 5, d: 'M0 0z' } })).toThrow('AAA');
    expect(() => parseOutlines({ AAA: null })).toThrow('AAA');
  });
});
