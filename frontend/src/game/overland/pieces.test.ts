import countriesRaw from '../../../public/data/countries.json?raw';
import worldRaw from '../../../public/data/world.topo.json?raw';
import type { DetailIndex } from '../../data/types';
import { parseCountries, parseWorld } from '../../data/validate';
import { countryDetails, projectDetail } from '../../map/detail';
import { getMapGeometry } from '../../map/geometry';
import { outlineRound, pieceBetween, ringRound } from './pieces';

const { shapes, toPoint } = getMapGeometry(parseWorld(JSON.parse(worldRaw)));
const countries = parseCountries(JSON.parse(countriesRaw));

const DETAIL = '../../../public/data/detail/';
const details = import.meta.glob<string>(
  '../../../public/data/detail/{index,AGO,AZE,MYS,IDN-*,RUS-*}.json',
  {
    query: '?raw',
    import: 'default',
    eager: true,
  },
);
const index = JSON.parse(details[`${DETAIL}index.json`]) as DetailIndex;

describe('the cut-off pieces', () => {
  it.each([
    ['COG', 'AGO', 'Cabinda'],
    ['POL', 'RUS', 'Kaliningrad'],
    ['TUR', 'AZE', 'Nakhchivan'],
    ['MYS', 'BRN', 'Borneo'],
    ['MYS', 'IDN', 'Borneo'],
    ['TLS', 'IDN', 'Timor'],
    ['PNG', 'IDN', 'New Guinea'],
  ])('has the outline of the piece alone between %s and %s: %s', (a, b, name) => {
    const piece = pieceBetween(a, b)!;
    expect(piece.name).toBe(name);
    const { d } = shapes.find(({ id }) => id === piece.of)!;
    const ring = ringRound(d, toPoint([...piece.at]))!;
    expect(ring).toMatch(/^M[^M]+Z$/);
    // Without the main part, where the capital is.
    const [capital] = countries.find(({ id }) => id === piece.of)!.capitalPositions!;
    expect(ringRound(d, toPoint(capital))).toBeDefined();
    expect(ringRound(ring, toPoint(capital))).toBeUndefined();
  });

  it('has no outline where the detail cuts the piece, or the cut would show as a coast', () => {
    const outline = (id: string, a: string, b: string) => {
      const parts = index.files
        .filter((entry) => entry.id === id)
        .map((entry) => projectDetail(entry, JSON.parse(details[`${DETAIL}${entry.file}`])));
      const { d } = shapes.find((shape) => shape.id === id)!;
      const point = toPoint([...pieceBetween(a, b)!.at]);
      return outlineRound(d, countryDetails(parts).get(id), point);
    };
    expect(outline('IDN', 'IDN', 'PNG')).toBeUndefined();
    expect(outline('IDN', 'IDN', 'TLS')).toBeDefined();
    expect(outline('RUS', 'POL', 'RUS')).toBeDefined();
    expect(outline('MYS', 'MYS', 'BRN')).toBeDefined();
    expect(outline('AGO', 'AGO', 'COG')).toBeDefined();
    expect(outline('AZE', 'AZE', 'TUR')).toBeDefined();
  });

  it('is nothing between other neighbours, or for a point outside', () => {
    expect(pieceBetween('RUS', 'LTU')).toBeUndefined();
    expect(ringRound('M0,0L4,0L4,4L0,4Z', [5, 2])).toBeUndefined();
    expect(ringRound('M0,0L4,0L4,4L0,4Z', [2, 2])).toBe('M0,0L4,0L4,4L0,4Z');
  });
});
