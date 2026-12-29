import worldRaw from '../../../public/data/world.topo.json?raw';
import { parseWorld } from '../../data/validate';
import { getMapGeometry } from '../../map/geometry';
import { pieceBetween, ringRound } from './pieces';

const { shapes, toPoint } = getMapGeometry(parseWorld(JSON.parse(worldRaw)));

describe('the cut-off pieces', () => {
  it.each([
    ['COG', 'AGO', 'Cabinda'],
    ['POL', 'RUS', 'Kaliningrad'],
    ['TUR', 'AZE', 'Nakhchivan'],
  ])('has the outline of the piece alone between %s and %s: %s', (a, b, name) => {
    const piece = pieceBetween(a, b)!;
    expect(piece.name).toBe(name);
    const { d } = shapes.find(({ id }) => id === piece.of)!;
    const ring = ringRound(d, toPoint([...piece.at]))!;
    expect(ring).toMatch(/^M[^M]+Z$/);
    expect(ring.length).toBeLessThan(d.length / 2);
  });

  it('is nothing between other neighbours, or for a point outside', () => {
    expect(pieceBetween('RUS', 'LTU')).toBeUndefined();
    expect(ringRound('M0,0L4,0L4,4L0,4Z', [5, 2])).toBeUndefined();
    expect(ringRound('M0,0L4,0L4,4L0,4Z', [2, 2])).toBe('M0,0L4,0L4,4L0,4Z');
  });
});
