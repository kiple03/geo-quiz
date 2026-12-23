import type { Topology } from 'topojson-specification';
import { fixtureGameData } from '../../test/fixtures';
import { requireDataset } from '../../data/load';
import { paintedLand, thinTopology } from './paintGlobe';

describe('thinTopology', () => {
  it('leaves out points close together, but keeps the ends of every line', () => {
    const line = Array.from({ length: 101 }, (_, i) => [i / 10, 0]);
    const topology: Topology = { type: 'Topology', arcs: [line], objects: {} };
    const [thin] = thinTopology(topology, 0.5).arcs;
    expect(thin.length).toBeLessThan(30);
    expect(thin[0]).toEqual([0, 0]);
    expect(thin.at(-1)).toEqual([10, 0]);
    expect(thinTopology(topology, 0).arcs[0]).toHaveLength(101);
  });

  it('reads the steps of a quantized topology as places', () => {
    const topology: Topology = {
      type: 'Topology',
      transform: { scale: [0.1, 0.1], translate: [5, 50] },
      arcs: [
        [
          [0, 0],
          [10, 0],
          [0, 10],
        ],
      ],
      objects: {},
    };
    const thin = thinTopology(topology, 0);
    expect(thin.transform).toBeUndefined();
    expect(thin.arcs[0]).toEqual([
      [5, 50],
      [6, 50],
      [6, 51],
    ]);
  });
});

describe('paintedLand', () => {
  it('has a shape for every country, whole and close', () => {
    const world = requireDataset(fixtureGameData, 'world');
    for (const detail of ['whole', 'close'] as const) {
      const { shapes } = paintedLand(world, detail);
      expect([...shapes.keys()]).toEqual(['AAA', 'BBB', 'NEU']);
      expect(shapes.get('AAA')?.geometry).toMatchObject({ type: 'MultiPolygon' });
    }
  });
});
