import type * as Press from './paperPress';
import type * as Globe from '../../game/globe/globePress';

describe('a drawing worker that cannot be loaded', () => {
  let workers: { onerror?: () => void; terminate: () => void }[] = [];
  beforeEach(() => {
    vi.resetModules();
    workers = [];
    vi.stubGlobal(
      'Worker',
      class {
        onerror?: () => void;
        constructor() {
          workers.push(this);
        }
        postMessage() {}
        terminate() {}
      },
    );
    vi.stubGlobal('OffscreenCanvas', class {});
  });
  afterEach(() => vi.unstubAllGlobals());

  it('is known before the first map asks for a drawing', async () => {
    const press: typeof Press = await import('./paperPress');
    press.warmPaper();
    expect(press.canDrawPaper()).toBe(true);
    workers[0].onerror!();
    expect(press.canDrawPaper()).toBe(false);
    const area = { left: 0, top: 0, width: 1, height: 1, k: 1, density: 1 };
    await expect(
      press.printPaper(area, [], {} as never, false, { around: Infinity }),
    ).resolves.toBeNull();
    expect(workers).toHaveLength(1);
  });

  it('leaves the globes of later rounds plain, not empty', async () => {
    const press: typeof Globe = await import('../../game/globe/globePress');
    const first = press.printGlobe({} as never, {} as never);
    workers[0].onerror!();
    await expect(first).resolves.toBeNull();
    expect(press.canPrintGlobe()).toBe(false);
    await expect(press.printGlobe({} as never, {} as never)).resolves.toBeNull();
  });
});
