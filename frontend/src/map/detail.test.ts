import indexRaw from '../../public/data/detail/index.json?raw';
import dnkRaw from '../../public/data/detail/DNK.json?raw';
import nor0Raw from '../../public/data/detail/NOR-0.json?raw';
import nor1Raw from '../../public/data/detail/NOR-1.json?raw';
import nor2Raw from '../../public/data/detail/NOR-2.json?raw';
import worldRaw from '../../public/data/world.topo.json?raw';
import type { DetailLoaders } from '../data/detail';
import type { DegreeBox, DetailEntry } from '../data/types';
import { parseDetail, parseDetailIndex, parseWorld } from '../data/validate';
import { countryDetail, countryDetails, degreeBoxes, entriesIn, projectDetail } from './detail';
import { missDistance } from './distance';
import { MAP_WIDTH, projectBox } from './geometry';

// Tests the generated files in public/data/detail/ (ADR 0042) and what the map does with them.
const world = parseWorld(JSON.parse(worldRaw));
const index = parseDetailIndex(JSON.parse(indexRaw));
const files: Record<string, string> = {
  'DNK.json': dnkRaw,
  'NOR-0.json': nor0Raw,
  'NOR-1.json': nor1Raw,
  'NOR-2.json': nor2Raw,
};
const loaders: DetailLoaders = {
  index: () => Promise.resolve(index),
  file: (entry) => Promise.resolve(parseDetail(JSON.parse(files[entry.file]), entry)),
};
const entry = (file: string) => index.files.find((e) => e.file === file)!;

describe('the detail files', () => {
  it('has a file for every shape of the map, and none for anything else', () => {
    const mapIds = new Set(world.objects.world.geometries.map((g) => g.id));
    expect(new Set(index.files.map((e) => e.id))).toEqual(mapIds);
  });

  it('cuts a large country into pieces with cells, and keeps a small one whole', () => {
    expect(entry('DNK.json').cell).toBeUndefined();
    const norway = index.files.filter((e) => e.id === 'NOR');
    expect(norway.length).toBeGreaterThan(1);
    expect(norway.every((e) => e.cell)).toBe(true);
  });

  it('rejects a file that is not the one its entry names', () => {
    expect(() => parseDetail(JSON.parse(dnkRaw), entry('NOR-0.json'))).toThrow(/id NOR/);
    expect(() => parseDetailIndex({ files: [{ file: '../x.json', id: 'X', boxes: [] }] })).toThrow(
      /index.json is invalid/,
    );
  });
});

describe('which files a view needs', () => {
  it('takes the files whose land is in view', () => {
    const view = projectBox([
      [8, 54.5],
      [13, 57.8],
    ]);
    const ids = new Set(entriesIn(index.files, degreeBoxes(view)).map((e) => e.id));
    expect(ids).toContain('DNK');
    expect(ids).not.toContain('AUS');
  });

  it('takes both sides of 180° when the view goes across it', () => {
    // Fiji to Samoa.
    const boxes = degreeBoxes(
      projectBox([
        [177, -19],
        [190, -13],
      ]),
    );
    expect(boxes).toHaveLength(2);
    const ids = entriesIn(index.files, boxes).map((e: DetailEntry) => e.id);
    expect(ids).toEqual(expect.arrayContaining(['FJI', 'WSM', 'ASM', 'TON']));
    expect(ids).not.toContain('AUS');
  });

  it("works across the map's cut, and on any copy of the map", () => {
    const [[x0, y0], [x1, y1]] = projectBox([
      [188, 64],
      [195, 67],
    ]);
    expect(x1).toBeGreaterThan(MAP_WIDTH);
    for (const copy of [-1, 0, 1]) {
      const boxes = degreeBoxes([
        [x0 + copy * MAP_WIDTH, y0],
        [x1 + copy * MAP_WIDTH, y1],
      ]);
      const ids = entriesIn(index.files, boxes).map((e: DetailEntry) => e.id);
      expect(new Set(ids)).toEqual(new Set(['RUS', 'USA']));
    }
  });

  it('takes everything for a view of the whole world', () => {
    const boxes = degreeBoxes([
      [0, 0],
      [MAP_WIDTH, 600],
    ]);
    expect(entriesIn(index.files, boxes)).toHaveLength(index.files.length);
  });
});

describe('what the map draws', () => {
  it('draws a whole country as its fill, a cut one as pieces with coast and a clip', async () => {
    const shapes = await Promise.all(
      ['DNK.json', 'NOR-0.json', 'NOR-1.json'].map(async (file) =>
        projectDetail(entry(file), await loaders.file(entry(file))),
      ),
    );
    const details = countryDetails(shapes);
    expect(details.get('DNK')).toEqual({
      fill: expect.stringMatching(/^M/),
      coast: null,
      clip: null,
    });
    const norway = details.get('NOR')!;
    expect(norway.coast).toMatch(/^M/);
    expect(norway.clip).toMatch(/^M-1e5/);
  });
});

describe('countryDetail', () => {
  it('puts a cut country together, its outline without the cuts', async () => {
    const norway = (await countryDetail('NOR', loaders))!;
    expect(norway.land.geometry.coordinates.length).toBeGreaterThan(100);
    // No line runs along a cut: lines end on one where they leave the cell, nothing more.
    const cuts = index.files.filter((e) => e.id === 'NOR').map((e) => e.cell![0]);
    const onCut = ([lon]: number[]) => cuts.some((cut) => cut > -9 && Math.abs(lon - cut) < 1e-6);
    const along = norway.outline.geometry.coordinates.filter((line) =>
      line.some((point, i) => i > 0 && onCut(point) && onCut(line[i - 1])),
    );
    expect(along).toEqual([]);
  });

  it('loads only the files that meet the given boxes', async () => {
    const file = vi.fn(loaders.file);
    const south: DegreeBox[] = [[10, 59, 11, 60]];
    await countryDetail('NOR', { ...loaders, file }, south);
    const all = index.files.filter((e) => e.id === 'NOR');
    expect(file.mock.calls.map(([e]) => e)).toEqual(entriesIn(all, south));
    expect(file.mock.calls.length).toBeLessThan(all.length);
    expect(await countryDetail('NOR', loaders, [[100, 0, 101, 1]])).toBeNull();
  });

  it('is null for a place with no detail, and rejects when a file fails', async () => {
    expect(await countryDetail('XXX', loaders)).toBeNull();
    await expect(
      countryDetail('DNK', { ...loaders, file: () => Promise.reject(new Error('offline')) }),
    ).rejects.toThrow('offline');
  });

  it('measures a miss on the finer outline about as on the map', async () => {
    const denmark = (await countryDetail('DNK', loaders))!;
    const berlin = projectBox([
      [13.4, 52.5],
      [13.4, 52.5],
    ])[0];
    const onMap = missDistance(world, 'DNK', berlin)!;
    const onDetail = missDistance(world, 'DNK', berlin, denmark.outline.geometry.coordinates)!;
    // The map's shape leaves out Gedser, Denmark's southern tip, due north of Berlin.
    expect(onDetail.km).toBeLessThan(onMap.km);
    expect(onMap.km - onDetail.km).toBeLessThan(20);
    expect(onDetail.direction).toBe('north');
  });
});
