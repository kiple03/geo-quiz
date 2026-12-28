import { renderHook } from '@testing-library/react';
import countriesRaw from '../../public/data/countries.json?raw';
import worldRaw from '../../public/data/world.topo.json?raw';
import { parseCountries, parseWorld } from '../data/validate';
import { getMapGeometry, projectBox } from './geometry';
import { PHONE_WORLD, resetLabelOf, usePhoneWorld } from './phoneWorld';
import { isSmallCountry } from './smallCountries';
import { nearestX } from './wrap';

/** A dot's radius (5 px) in map units, with the map as wide as a small phone. */
const ROOM = 14;

describe('The whole world on a phone', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('has every country in view, with room for its dot', () => {
    const [[left, top], [right, bottom]] = projectBox(PHONE_WORLD);
    const { shapes } = getMapGeometry(parseWorld(JSON.parse(worldRaw)));
    const countries = parseCountries(JSON.parse(countriesRaw)).filter((c) => c.isCountry);
    expect(countries).toHaveLength(197);
    const outside = countries.filter(({ id }) => {
      const { labelPoint, mainKm2 } = shapes.find((s) => s.id === id)!;
      const room = isSmallCountry({ mainKm2 }) ? ROOM : 0;
      const x = nearestX(labelPoint[0], (left + right) / 2);
      const y = labelPoint[1];
      return x < left + room || x > right - room || y < top + room || y > bottom - room;
    });
    expect(outside.map(({ name }) => name)).toEqual([]);
  });

  it('is only for a phone, and a round of the whole world', () => {
    const view = (wholeWorld: boolean) =>
      renderHook(() => usePhoneWorld(wholeWorld)).result.current;
    expect(view(true)).toBeUndefined();
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    expect(view(true)).toBe(PHONE_WORLD);
    expect(view(false)).toBeUndefined();
  });

  it('still calls it the whole map', () => {
    expect(resetLabelOf(PHONE_WORLD)).toBe('Show the whole map');
    expect(resetLabelOf(undefined)).toBe('Show the whole map');
    expect(
      resetLabelOf([
        [0, 0],
        [9, 9],
      ]),
    ).toBe('Show the whole region');
  });
});
