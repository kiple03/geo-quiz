import worldRaw from '../../../public/data/world.topo.json?raw';
import { parseWorld } from '../../data/validate';
import { countryCloseUp, type Box } from './atlasSketch';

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
});
