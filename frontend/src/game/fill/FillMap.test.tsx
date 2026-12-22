import { act, fireEvent, render, screen } from '@testing-library/react';
import worldRaw from '../../../public/data/world.topo.json?raw';
import { parseWorld } from '../../data/validate';
import { useMapDetail } from '../../map/useMapDetail';
import { fixtureWorld } from '../../test/fixtures';
import type { AtlasTint } from '../regions';
import FillMap, { type FillMapProps } from './FillMap';

// The real one, unless a test says what detail is shown.
vi.mock('../../map/useMapDetail', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../map/useMapDetail')>();
  return { ...real, useMapDetail: vi.fn(real.useMapDetail) };
});

const world = fixtureWorld;
const area = new Set(['AAA', 'BBB']);
const tintOf = (id: string): AtlasTint => (id === 'AAA' ? 'rose' : 'sage');
const firstCopy = (container: HTMLElement) => container.querySelector('[data-copy="0"]')!;

function draw(props: Partial<FillMapProps> = {}) {
  return render(
    <FillMap
      world={world}
      area={area}
      tintOf={tintOf}
      found={[]}
      hard={false}
      label="Your map: 0 of 2 countries"
      {...props}
    />,
  );
}

describe('FillMap', () => {
  it('is one image for screen readers, with no names', () => {
    const { container } = draw();
    expect(screen.getByRole('img', { name: 'Your map: 0 of 2 countries' })).toBeInTheDocument();
    expect(container.querySelector('svg text')).toBeNull();
    expect(container.querySelector('circle.world-map__marker')).toBeNull();
  });

  it('colours found countries by region and greys land outside the game', () => {
    const { container } = draw({ found: ['AAA'], latest: { id: 'AAA', key: 1 } });
    const copy = firstCopy(container);
    expect(copy.querySelector('[data-id="AAA"]')).toHaveClass(
      'fill-map__shape--found',
      'fill-map__shape--rose',
      'fill-map__shape--new',
    );
    expect(copy.querySelector('[data-id="BBB"]')).not.toHaveClass('fill-map__shape--found');
    expect(copy.querySelector('[data-id="NEU"]')).toHaveClass('fill-map__shape--outside');
    // Marked: a ring or an outline, by its size on screen.
    expect(copy.querySelector('[data-mark-for="AAA"]')).toBeInTheDocument();
  });

  it('pulses a country found already', () => {
    const { container } = draw({ found: ['AAA'], pulse: { id: 'AAA', key: 2 } });
    expect(firstCopy(container).querySelector('.fill-map__mark--pulse')).toBeInTheDocument();
  });

  it('gives no borders away in hard mode', () => {
    const { container } = draw({ hard: true, found: ['AAA'] });
    const copy = firstCopy(container);
    expect(copy.querySelector('.fill-map__land')).toBeInTheDocument();
    expect(copy.querySelector('.fill-map__coast')).toBeInTheDocument();
    expect([...copy.querySelectorAll('[data-id]')].map((el) => el.getAttribute('data-id'))).toEqual(
      ['AAA'],
    );
  });

  it('greys the land outside the region in hard mode, not its territories', () => {
    const regionOf = (id: string) => (id === 'AAA' ? 'Europe' : id === 'BBB' ? 'Asia' : undefined);
    const { container } = draw({ hard: true, region: 'Europe', regionOf });
    const lands = firstCopy(container).querySelectorAll('.fill-map__land');
    expect(lands).toHaveLength(2);
    expect(lands[0]).toHaveClass('fill-map__land--outside');
    expect(lands[1]).not.toHaveClass('fill-map__land--outside');
    expect(firstCopy(container).querySelectorAll('[data-id]')).toHaveLength(0);
  });

  it('drops the name when the map moves by itself', async () => {
    const { container } = draw({ found: ['AAA'], nameOf: (id) => `Name of ${id}` });
    const label = container.querySelector('.fill-map__pointed')!;
    fireEvent.pointerMove(firstCopy(container).querySelector('[data-id="AAA"]')!);
    expect(label).toBeVisible();
    const layer = firstCopy(container).parentElement!;
    await act(async () => layer.setAttribute('transform', 'translate(5,0) scale(2)'));
    expect(label).not.toBeVisible();
  });

  it('names a found country pointed at, never one still to find', () => {
    const { container } = draw({ found: ['AAA'], nameOf: (id) => `Name of ${id}` });
    const label = container.querySelector('.fill-map__pointed')!;
    const copy = firstCopy(container);
    fireEvent.pointerMove(copy.querySelector('[data-id="BBB"]')!);
    expect(label).not.toBeVisible();
    fireEvent.pointerMove(copy.querySelector('[data-id="AAA"]')!);
    expect(label).toBeVisible();
    expect(label).toHaveTextContent('Name of AAA');
    // Lifted, in its region's colour.
    const lift = copy.querySelector('.fill-map__lift')!;
    expect(lift.querySelector('.fill-map__lifted.fill-map__shape--rose')).toBeInTheDocument();
    fireEvent.pointerMove(container.querySelector('svg')!);
    expect(label).not.toBeVisible();
    expect(lift).toBeEmptyDOMElement();
    // A tap.
    fireEvent.click(copy.querySelector('[data-id="AAA"]')!);
    expect(label).toBeVisible();
  });

  it('outlines a country cut into pieces along its finer borders', () => {
    const finer = { fill: 'M1,1Z', coast: 'M2,2Z', clip: 'M3,3Z' };
    vi.mocked(useMapDetail).mockReturnValue({
      detail: new Map([['AAA', finer]]),
      onZoom: vi.fn(),
      onZoomStart: vi.fn(),
      onZoomEnd: vi.fn(),
    });
    const { container, rerender } = draw({
      found: ['AAA'],
      latest: { id: 'AAA', key: 1 },
      nameOf: (id) => `Name of ${id}`,
    });
    const copy = firstCopy(container);
    fireEvent.pointerMove(copy.querySelector('[data-id="AAA"]')!);
    for (const part of ['.fill-map__lift', '.fill-map__mark--new']) {
      const [own, fine, ...more] = copy.querySelectorAll(`${part} .fill-map__outline`);
      // The map's own outline only where no piece is loaded.
      expect(own).toHaveAttribute('clip-path');
      expect(fine).toHaveAttribute('d', finer.coast);
      expect(more).toHaveLength(0);
    }
    // The detail may have islands far off the shape: never hidden as out of view, also once
    // the country is no longer the latest.
    rerender(
      <FillMap world={world} area={area} tintOf={tintOf} found={['AAA']} hard={false} label="" />,
    );
    expect(copy.querySelector('[data-cull="BBB"]')).toBeInTheDocument();
    expect(copy.querySelector('[data-id="AAA"]')).toBeInTheDocument();
    expect(copy.querySelector('[data-cull="AAA"]')).toBeNull();
    vi.mocked(useMapDetail).mockRestore();
  });

  it('draws the real world as one land in hard mode', () => {
    const real = parseWorld(JSON.parse(worldRaw));
    const { container } = render(
      <FillMap world={real} area={new Set()} tintOf={() => undefined} found={[]} hard label="" />,
    );
    const copy = firstCopy(container);
    expect(copy.querySelectorAll('[data-id]')).toHaveLength(0);
    expect(copy.querySelector('.fill-map__land')!.getAttribute('d')!.length).toBeGreaterThan(1000);
  });

  it('hatches missed countries at the end, and names one tapped', () => {
    const onPick = vi.fn();
    const { container, rerender } = draw({ found: ['AAA'], missed: ['BBB'], onPick });
    const copy = firstCopy(container);
    expect(copy.querySelector('[data-hatch-for="BBB"]')).toBeInTheDocument();
    fireEvent.click(copy.querySelector('[data-id="AAA"]')!);
    expect(onPick).not.toHaveBeenCalled();
    fireEvent.click(copy.querySelector('[data-id="BBB"]')!);
    expect(onPick).toHaveBeenCalledWith('BBB');

    rerender(
      <FillMap
        world={world}
        area={area}
        tintOf={tintOf}
        found={['AAA']}
        missed={['BBB']}
        picked={{ id: 'BBB', key: 1, name: 'Bravo' }}
        onPick={onPick}
        hard={false}
        label=""
      />,
    );
    expect(container.querySelector('.fill-map__name')).toHaveTextContent('Bravo');
  });
});
