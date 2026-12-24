import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import worldRaw from '../../public/data/world.topo.json?raw';
import { parseWorld } from '../data/validate';
import { fixtureWorld } from '../test/fixtures';
import { getMapGeometry } from './geometry';
import { MAX_ZOOM, maxZoomFor } from './useMapZoom';
import WorldMap from './WorldMap';

const world = fixtureWorld;
const realWorld = parseWorld(JSON.parse(worldRaw));
const countryIds = new Set(['AAA', 'BBB']);

/** Where a keyboard answer is placed: the middle of the country's main part. */
const labelPointOf = (id: string) =>
  getMapGeometry(world).shapes.find((s) => s.id === id)!.labelPoint;

function shape(container: HTMLElement, id: string) {
  const el = container.querySelector(`[data-id="${id}"]`);
  if (!el) throw new Error(`no shape ${id}`);
  return el;
}

/** The map is drawn twice, side by side (ADR 0043): this is the first of the two. */
const firstCopy = (container: HTMLElement) => container.querySelector('[data-copy="0"]')!;

describe('WorldMap', () => {
  it('draws one path per shape', () => {
    const { container } = render(<WorldMap world={world} clickableIds={countryIds} />);
    expect(screen.getByRole('application', { name: 'World map' })).toBeInTheDocument();
    expect(firstCopy(container).querySelectorAll('[data-id]')).toHaveLength(3);
  });

  it('reports clicks on countries but not on neutral land', async () => {
    const user = userEvent.setup();
    const onCountryClick = vi.fn();
    const { container } = render(
      <WorldMap world={world} clickableIds={countryIds} onCountryClick={onCountryClick} />,
    );

    await user.click(shape(container, 'BBB'));
    await user.click(shape(container, 'NEU'));

    expect(onCountryClick).toHaveBeenCalledTimes(1);
    expect(onCountryClick).toHaveBeenCalledWith('BBB', expect.any(Array));
    expect(shape(container, 'NEU')).toHaveClass('world-map__shape--neutral');
    expect(shape(container, 'BBB')).toHaveClass('world-map__shape--clickable');
  });

  it('is read-only without a click handler', () => {
    const { container } = render(<WorldMap world={world} clickableIds={countryIds} />);
    expect(shape(container, 'AAA')).not.toHaveClass('world-map__shape--clickable');
  });

  it('marks highlighted shapes and draws them on top', () => {
    const { container } = render(
      <WorldMap
        world={world}
        clickableIds={countryIds}
        highlights={{ AAA: 'reveal', BBB: 'wrong' }}
      />,
    );
    expect(shape(container, 'AAA')).toHaveClass('world-map__shape--reveal');
    expect(shape(container, 'BBB')).toHaveClass('world-map__shape--wrong');

    const order = [...firstCopy(container).querySelectorAll('[data-id]')].map((el) =>
      el.getAttribute('data-id'),
    );
    expect(order).toEqual(['NEU', 'AAA', 'BBB']);
  });

  it('draws the current answer over earlier ones, so its outline is not covered', () => {
    const { container } = render(
      <WorldMap
        world={world}
        clickableIds={countryIds}
        highlights={{ AAA: 'reveal', BBB: 'past-correct' }}
      />,
    );
    const order = [...firstCopy(container).querySelectorAll('[data-id]')].map((el) =>
      el.getAttribute('data-id'),
    );
    expect(order).toEqual(['NEU', 'BBB', 'AAA']);
  });

  it('puts a clickable dot on small countries, and only on those', async () => {
    const user = userEvent.setup();
    const ids = new Set(['VAT', 'MLT', 'NOR']);
    const onCountryClick = vi.fn();
    const { container } = render(
      <WorldMap world={realWorld} clickableIds={ids} onCountryClick={onCountryClick} />,
    );

    const markers = [...firstCopy(container).querySelectorAll('circle.world-map__marker')];
    expect(markers.map((m) => m.getAttribute('data-id')).sort()).toEqual(['MLT', 'VAT']);

    await user.click(markers.find((m) => m.getAttribute('data-id') === 'VAT')!);
    expect(onCountryClick).toHaveBeenCalledWith('VAT', expect.any(Array));
  });

  it('shrinks dots as the map zooms in, so they keep their size on screen', async () => {
    const user = userEvent.setup();
    const { container } = render(<WorldMap world={realWorld} clickableIds={new Set(['VAT'])} />);
    const marker = container.querySelector('.world-map__marker')!;
    expect(marker.getAttribute('r')).toBe('5');

    await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(marker.getAttribute('r')).toBe('1.25');
  });

  it('hides a dot once its country is big enough on screen to click by itself', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <WorldMap world={realWorld} clickableIds={new Set(['CYP', 'VAT'])} />,
    );
    const marker = (id: string) => container.querySelector(`.world-map__marker[data-id="${id}"]`)!;
    expect(marker('CYP')).not.toHaveAttribute('display');

    for (let i = 0; i < 4; i++) await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(marker('CYP')).toHaveAttribute('display', 'none');
    expect(marker('VAT')).not.toHaveAttribute('display');
  });

  it('draws one mark for a crowd, but the answer always has a dot of its own', () => {
    const caribbean = new Set(['LCA', 'VCT', 'BRB', 'GRD']);
    const { container, rerender } = render(<WorldMap world={realWorld} clickableIds={caribbean} />);
    const shown = () =>
      [...firstCopy(container).querySelectorAll('.world-map__marker:not([display])')].map((el) =>
        el.getAttribute('data-id'),
      );
    expect(firstCopy(container).querySelectorAll('.world-map__crowd')).toHaveLength(1);
    expect(shown()).toEqual([]);

    rerender(
      <WorldMap world={realWorld} clickableIds={caribbean} highlights={{ LCA: 'reveal' }} />,
    );
    expect(shown()).toEqual(['LCA']);
  });

  it('circles small ring shapes, but not ones that are easy to see', () => {
    const { container } = render(
      <WorldMap
        world={realWorld}
        clickableIds={new Set(['LUX', 'RUS'])}
        highlights={{ LUX: 'reveal' }}
        ringIds={['LUX', 'RUS']}
      />,
    );
    const ring = (id: string) => container.querySelector(`[data-ring-for="${id}"]`)!;
    expect(ring('LUX')).toHaveClass('world-map__ring--reveal');
    expect(ring('LUX')).not.toHaveAttribute('display');
    expect(ring('RUS')).toHaveAttribute('display', 'none');
    // Rings are decoration, not extra click targets.
    expect(ring('LUX')).not.toHaveAttribute('data-id');
  });

  it('hatches found countries green and missed ones red, over their fill', () => {
    const { container } = render(
      <WorldMap
        world={world}
        clickableIds={countryIds}
        highlights={{ AAA: 'past-correct', BBB: 'past-wrong' }}
      />,
    );
    const hatching = (id: string) =>
      [...container.querySelectorAll('.world-map__hatching')].find(
        (el) => el.getAttribute('d') === shape(container, id).getAttribute('d'),
      )!;
    const pattern = (id: string) =>
      container.querySelector(
        `pattern${/url\((#[^)]+)\)/.exec(hatching(id).getAttribute('fill')!)![1]}`,
      )!;
    expect(pattern('AAA').querySelector('.world-map__hatch-line--ok')).not.toBeNull();
    expect(pattern('BBB').querySelector('.world-map__hatch-line--wrong')).not.toBeNull();
    // Decoration over the shape: never a click target of its own.
    expect(hatching('AAA')).not.toHaveAttribute('data-id');
  });

  it('thins the hatching as the map zooms in, so it keeps its size on screen', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <WorldMap world={world} clickableIds={countryIds} highlights={{ AAA: 'correct' }} />,
    );
    const transform = () =>
      container.querySelector('.world-map__hatch')!.getAttribute('patternTransform');
    expect(transform()).toBe('rotate(45) scale(1)');
    await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(transform()).toBe('rotate(45) scale(0.5)');
  });

  it('inks in the border of the answer just given, not of earlier ones', () => {
    const { container } = render(
      <WorldMap
        world={world}
        clickableIds={countryIds}
        highlights={{ AAA: 'reveal', BBB: 'past-correct' }}
      />,
    );
    expect(shape(container, 'AAA')).toHaveAttribute('pathLength', '1');
    expect(shape(container, 'BBB')).not.toHaveAttribute('pathLength');
  });

  it('marks a right answer with a pin, hidden from screen readers', () => {
    const { container } = render(
      <WorldMap
        world={world}
        clickableIds={countryIds}
        answer={{ point: [500, 200], correct: true }}
      />,
    );
    const mark = container.querySelector('.world-map__answer')!;
    expect(mark).toHaveClass('world-map__answer--right');
    expect(mark).toHaveAttribute('aria-hidden', 'true');
    expect(mark.querySelector('.world-map__pin')).not.toBeNull();
    expect(mark.querySelector('.world-map__miss')).toBeNull();
  });

  it('marks a miss with a pin, a line to the right country and how far off it was', () => {
    const { container } = render(
      <WorldMap
        world={world}
        clickableIds={countryIds}
        answer={{
          point: [500, 200],
          correct: false,
          miss: { edge: [540, 200], label: '140 km off' },
        }}
      />,
    );
    const mark = container.querySelector('.world-map__answer')!;
    expect(mark).toHaveClass('world-map__answer--wrong');
    expect(mark.querySelector('.world-map__miss-label')).toHaveTextContent('140 km off');
    // Drawn in screen px from the pin (one map unit is one px in jsdom), along the line.
    expect(mark.querySelector('.world-map__miss-line')).toHaveAttribute('x2', '40');
    expect(mark.querySelector('.world-map__miss')).toHaveAttribute(
      'transform',
      'translate(500 200) rotate(0) scale(1)',
    );
  });

  it('is drawn twice, side by side, and a click on the second copy counts', () => {
    const onCountryClick = vi.fn();
    const { container } = render(
      <WorldMap world={world} clickableIds={countryIds} onCountryClick={onCountryClick} />,
    );
    const [, second] = container.querySelectorAll('[data-copy]');
    expect(second).toHaveAttribute('transform', 'translate(1000)');
    fireEvent.click(second.querySelector('path[data-id="BBB"]')!);
    expect(onCountryClick).toHaveBeenCalledWith('BBB', expect.anything());
  });

  it('keeps the answer mark the same size on screen when the map zooms', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <WorldMap
        world={world}
        clickableIds={countryIds}
        answer={{ point: [500, 200], correct: true }}
      />,
    );
    const pin = container.querySelector('.world-map__pin')!;
    expect(pin).toHaveAttribute('transform', 'translate(500 200) scale(1)');
    await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    // The point moves with the zoom; the pin's scale stays.
    expect(pin.getAttribute('transform')).toMatch(/^translate\([\d.]+ [\d.]+\) scale\(1\)$/);
    expect(pin.getAttribute('transform')).not.toBe('translate(500 200) scale(1)');
  });

  it('shows the pointing hand only while a question waits for an answer', () => {
    const { rerender } = render(
      <WorldMap world={world} clickableIds={countryIds} onCountryClick={() => {}} />,
    );
    const map = screen.getByRole('application', { name: 'World map' });
    expect(map).toHaveClass('world-map__svg--answering');
    rerender(<WorldMap world={world} clickableIds={countryIds} />);
    expect(map).not.toHaveClass('world-map__svg--answering');
  });
});

/** The zoom transform d3-zoom wrote to the map layer, as x/y offset and scale. */
function view(container: HTMLElement) {
  const transform = container.querySelector('.world-map__svg > g')?.getAttribute('transform');
  const match = /translate\(([^,]+),([^)]+)\) scale\(([^)]+)\)/.exec(transform ?? '');
  if (!match) throw new Error(`no zoom transform: ${transform}`);
  const [x, y, k] = match.slice(1).map(Number);
  return { x, y, k };
}

describe('maxZoomFor', () => {
  it('lets smaller maps zoom further, so the deepest zoom shows the same detail', () => {
    expect(maxZoomFor(0)).toBe(MAX_ZOOM);
    expect(maxZoomFor(1.15)).toBe(MAX_ZOOM);
    expect(maxZoomFor(2.3)).toBe(MAX_ZOOM);
    expect(maxZoomFor(0.375)).toBeCloseTo(MAX_ZOOM * (1.15 / 0.375));
  });
});

describe('WorldMap zoom', () => {
  const { width, height, shapes } = getMapGeometry(world);

  it('starts with the whole map and zooms with the buttons', async () => {
    const user = userEvent.setup();
    const { container } = render(<WorldMap world={world} clickableIds={countryIds} />);
    expect(view(container).k).toBe(1);

    await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(view(container).k).toBe(2);
    await user.click(screen.getByRole('button', { name: 'Zoom out' }));
    expect(view(container).k).toBe(1);
    // Never further out than the whole map.
    await user.click(screen.getByRole('button', { name: 'Zoom out' }));
    expect(view(container).k).toBe(1);

    for (let i = 0; i < 10; i++) await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(view(container).k).toBe(MAX_ZOOM);

    await user.click(screen.getByRole('button', { name: 'Show the whole map' }));
    expect(view(container)).toEqual({ x: 0, y: 0, k: 1 });
  });

  it('moves revealed shapes into view, but leaves the view alone if they are visible', async () => {
    const user = userEvent.setup();
    const { container, rerender } = render(
      <WorldMap world={world} clickableIds={countryIds} revealIds={['AAA']} />,
    );
    expect(view(container)).toEqual({ x: 0, y: 0, k: 1 });

    // Zoomed far in on the middle of the map, NEU (40–50°E) is off-screen.
    for (let i = 0; i < 4; i++) await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    const neu = shapes.find((s) => s.id === 'NEU')!;
    const visible = () => {
      const { x, y, k } = view(container);
      const [[x0, y0], [x1, y1]] = neu.bounds;
      return x0 >= -x / k && y0 >= -y / k && x1 <= (width - x) / k && y1 <= (height - y) / k;
    };
    expect(visible()).toBe(false);

    rerender(<WorldMap world={world} clickableIds={countryIds} revealIds={['NEU']} />);
    expect(visible()).toBe(true);
    expect(view(container).k).toBeLessThanOrEqual(MAX_ZOOM);
  });

  it("keeps the answer's miss line in view, which may end at a far part", async () => {
    const user = userEvent.setup();
    const { container, rerender } = render(<WorldMap world={world} clickableIds={countryIds} />);
    for (let i = 0; i < 4; i++) await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    // The line ends in NEU, off-screen; the revealed shape itself is in view.
    const [[nx0, ny0], [nx1, ny1]] = shapes.find((s) => s.id === 'NEU')!.bounds;
    const edge: [number, number] = [(nx0 + nx1) / 2, (ny0 + ny1) / 2];
    const inView = ([px, py]: [number, number]) => {
      const { x, y, k } = view(container);
      return px >= -x / k && py >= -y / k && px <= (width - x) / k && py <= (height - y) / k;
    };
    expect(inView(edge)).toBe(false);

    const { x, y, k } = view(container);
    const middle: [number, number] = [(width / 2 - x) / k, (height / 2 - y) / k];
    rerender(
      <WorldMap
        world={world}
        clickableIds={countryIds}
        revealIds={[]}
        answer={{ point: middle, correct: false, miss: { edge, label: '900 km off' } }}
      />,
    );
    expect(inView(edge)).toBe(false); // nothing to reveal: the view stays
    rerender(
      <WorldMap
        world={world}
        clickableIds={countryIds}
        revealIds={['AAA']}
        answer={{ point: middle, correct: false, miss: { edge, label: '900 km off' } }}
      />,
    );
    expect(inView(edge)).toBe(true);
  });

  it("reveals a shape's main part only, not its far-off parts", async () => {
    // France: Europe, not French Guiana, Réunion or the islands of the Pacific.
    const geometry = getMapGeometry(realWorld);
    const fra = geometry.shapes.find((s) => s.id === 'FRA')!;
    const user = userEvent.setup();
    const { container, rerender } = render(
      <WorldMap world={realWorld} clickableIds={new Set(['FRA'])} />,
    );
    for (let i = 0; i < 4; i++) await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    rerender(<WorldMap world={realWorld} clickableIds={new Set(['FRA'])} revealIds={['FRA']} />);

    const { x, y, k } = view(container);
    const [[x0, y0], [x1, y1]] = fra.labelBounds;
    expect(x0 >= -x / k && y0 >= -y / k).toBe(true);
    expect(x1 <= (geometry.width - x) / k && y1 <= (geometry.height - y) / k).toBe(true);
    // Still zoomed in: the whole of France's parts would need the whole map.
    expect(k).toBeGreaterThan(4);
  });

  it('zooms out for the next question, but not all the way', async () => {
    const user = userEvent.setup();
    const first = render(<WorldMap world={world} clickableIds={countryIds} />);
    await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    first.unmount();

    const next = render(<WorldMap world={world} clickableIds={countryIds} initialView="return" />);
    expect(view(next.container).k).toBe(1.5);
  });

  describe('with a home area (e.g. a region)', () => {
    // AAA is the square 0–10°E, 0–10°N.
    const home: [[number, number], [number, number]] = [
      [0, 0],
      [10, 10],
    ];
    const aaa = shapes.find((s) => s.id === 'AAA')!;
    const inView = (container: HTMLElement) => {
      const { x, y, k } = view(container);
      const [[x0, y0], [x1, y1]] = aaa.bounds;
      const eps = 1e-6;
      return (
        x0 >= -x / k - eps &&
        y0 >= -y / k - eps &&
        x1 <= (width - x) / k + eps &&
        y1 <= (height - y) / k + eps
      );
    };

    it('starts zoomed in on it, and the reset button goes back there', async () => {
      const user = userEvent.setup();
      const { container } = render(
        <WorldMap world={world} clickableIds={countryIds} homeArea={home} />,
      );
      const start = view(container);
      expect(start.k).toBeGreaterThan(4);
      expect(inView(container)).toBe(true);

      // The player can still zoom out to the whole world.
      for (let i = 0; i < 6; i++) {
        await user.click(screen.getByRole('button', { name: 'Zoom out' }));
      }
      expect(view(container).k).toBe(1);

      await user.click(screen.getByRole('button', { name: 'Show the whole region' }));
      expect(view(container)).toEqual(start);
    });

    it('goes back there with the 0 key too', async () => {
      const user = userEvent.setup();
      const { container } = render(
        <WorldMap world={world} clickableIds={countryIds} homeArea={home} />,
      );
      const start = view(container);
      await user.click(screen.getByRole('button', { name: 'Zoom out' }));
      screen.getByRole('application').focus();
      await user.keyboard('0');
      expect(view(container)).toEqual(start);
    });

    it('zooms out for the next question, and stays inside the area', async () => {
      const user = userEvent.setup();
      const first = render(<WorldMap world={world} clickableIds={countryIds} homeArea={home} />);
      const start = view(first.container);
      await user.click(screen.getByRole('button', { name: 'Zoom in' }));
      await user.click(screen.getByRole('button', { name: 'Zoom in' }));
      first.unmount();

      const next = render(
        <WorldMap world={world} clickableIds={countryIds} homeArea={home} initialView="return" />,
      );
      const { x, y, k } = view(next.container);
      expect(k).toBeCloseTo(start.k * 1.5);
      expect(-x / k).toBeGreaterThanOrEqual(-start.x / start.k - 1e-6);
      expect((width - x) / k).toBeLessThanOrEqual((width - start.x) / start.k + 1e-6);
      expect(-y / k).toBeGreaterThanOrEqual(-start.y / start.k - 1e-6);
    });
  });

  describe('with animations (no reduced-motion preference)', () => {
    beforeEach(() => {
      vi.stubGlobal('matchMedia', (query: string) => ({
        matches: false,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }));
    });
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('adds up quick button presses instead of restarting from mid-animation', async () => {
      const user = userEvent.setup();
      const { container } = render(<WorldMap world={world} clickableIds={countryIds} />);
      const zoomIn = screen.getByRole('button', { name: 'Zoom in' });
      await user.click(zoomIn);
      await user.click(zoomIn);
      await user.click(zoomIn);
      await waitFor(() => expect(view(container).k).toBe(8));
    });

    it('zooms out from where the last question left the map', async () => {
      const user = userEvent.setup();
      const first = render(<WorldMap world={world} clickableIds={countryIds} />);
      await user.click(screen.getByRole('button', { name: 'Zoom in' }));
      // Unmounted halfway: the glide starts from where that zoom was going.
      first.unmount();

      const next = render(
        <StrictMode>
          <WorldMap world={world} clickableIds={countryIds} initialView="return" />
        </StrictMode>,
      );
      expect(view(next.container).k).toBeGreaterThan(1.5);
      await waitFor(() => expect(view(next.container).k).toBe(1.5));
    });
  });
});

/** Where things are on screen, which jsdom doesn't know: one map unit is one px. */
function stubScreen() {
  const layerOf = (el: Element) =>
    /translate\(([^,]+),([^)]+)\) scale\(([^)]+)\)/.exec(el.getAttribute('transform') ?? '')!;
  vi.stubGlobal(
    'DOMPoint',
    class {
      x: number;
      y: number;
      constructor(x: number, y: number) {
        this.x = x;
        this.y = y;
      }
      matrixTransform(inverse: (x: number, y: number) => [number, number]) {
        const [x, y] = inverse(this.x, this.y);
        return { x, y };
      }
    },
  );
  Object.defineProperty(SVGElement.prototype, 'getScreenCTM', {
    configurable: true,
    value(this: Element) {
      const [x, y, k] = layerOf(this).slice(1).map(Number);
      return { inverse: () => (px: number, py: number) => [(px - x) / k, (py - y) / k] };
    },
  });
}

describe('WorldMap clicks near small countries (ADR 0037)', () => {
  beforeEach(stubScreen);
  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(SVGElement.prototype, 'getScreenCTM');
  });

  const real = getMapGeometry(realWorld).shapes;
  const spot = (id: string) => real.find((s) => s.id === id)!.labelPoint;
  const ocean = (container: HTMLElement) => container.querySelector('.world-map__svg')!;
  const press = (el: Element, [x, y]: [number, number], pointerType: string) => {
    fireEvent(el, Object.assign(new MouseEvent('pointerdown', { bubbles: true }), { pointerType }));
    fireEvent.click(el, { clientX: x, clientY: y });
  };

  it('answers with an island a finger lands near, at its middle; a mouse must be closer', () => {
    const onCountryClick = vi.fn();
    const { container } = render(
      <WorldMap
        world={realWorld}
        clickableIds={new Set(['MLT'])}
        onCountryClick={onCountryClick}
      />,
    );
    const [x, y] = spot('MLT');
    press(ocean(container), [x, y + 16], 'mouse');
    expect(onCountryClick).not.toHaveBeenCalled();
    press(ocean(container), [x, y + 16], 'touch');
    expect(onCountryClick).toHaveBeenCalledExactlyOnceWith('MLT', [x, y]);
  });

  it('zooms in on a crowd instead of answering', () => {
    const onCountryClick = vi.fn();
    const { container } = render(
      <WorldMap
        world={realWorld}
        clickableIds={new Set(['LCA', 'VCT'])}
        onCountryClick={onCountryClick}
      />,
    );
    press(ocean(container), spot('LCA'), 'mouse');
    expect(onCountryClick).not.toHaveBeenCalled();
    expect(view(container).k).toBeGreaterThan(5);
    expect(firstCopy(container).querySelector('.world-map__crowd')).toBeNull();
  });

  it('shows what a mouse points at, until the answer', () => {
    const map = (onCountryClick?: () => void) => (
      <WorldMap world={realWorld} clickableIds={new Set(['MLT'])} onCountryClick={onCountryClick} />
    );
    const { container, rerender } = render(map(() => {}));
    const [x, y] = spot('MLT');
    const move = (pointerType: string) =>
      fireEvent(
        ocean(container),
        Object.assign(
          new MouseEvent('pointermove', { bubbles: true, clientX: x, clientY: y + 5 }),
          { pointerType },
        ),
      );
    move('touch');
    expect(container.querySelector('[data-pointed]')).toBeNull();
    move('mouse');
    expect(shape(container, 'MLT')).toHaveAttribute('data-pointed');
    rerender(map());
    expect(container.querySelector('[data-pointed]')).toBeNull();
  });
});

describe('WorldMap keyboard play', () => {
  const names: Record<string, string> = { AAA: 'Alphaland', BBB: 'Betaland' };
  const nameOf = (id: string) => names[id] ?? id;
  const map = () => screen.getByRole('application', { name: 'World map' });
  const cursorIds = (container: HTMLElement) =>
    [...firstCopy(container).querySelectorAll('[data-cursor-for]')].map((el) =>
      el.getAttribute('data-cursor-for'),
    );

  it('is a single tab stop, with the task and the keys in its description', async () => {
    const user = userEvent.setup();
    render(<WorldMap world={world} clickableIds={countryIds} description="Find Alphaland" />);
    await user.tab();
    expect(map()).toHaveFocus();
    expect(map()).toHaveAccessibleDescription(/^Find Alphaland\. Use the arrow keys/);
    // The next tab stop is the zoom buttons, not the countries.
    await user.tab();
    expect(screen.getByRole('button', { name: 'Zoom in' })).toHaveFocus();
  });

  it('moves a cursor with the arrow keys, announces it, and answers with Enter', async () => {
    const user = userEvent.setup();
    const onCountryClick = vi.fn();
    const { container } = render(
      <WorldMap
        world={world}
        clickableIds={countryIds}
        onCountryClick={onCountryClick}
        nameOf={nameOf}
      />,
    );
    map().focus();
    // No cursor until the first arrow key, so mouse players never see one.
    expect(cursorIds(container)).toEqual([]);

    // The first press starts at the country nearest the middle of the view (AAA, at
    // 0–10°E); neutral land (NEU) is skipped.
    await user.keyboard('{ArrowRight}');
    expect(cursorIds(container)).toEqual(['AAA']);
    expect(screen.getByText('Alphaland')).toBeInTheDocument();

    await user.keyboard('{ArrowRight}');
    expect(cursorIds(container)).toEqual(['BBB']);
    expect(screen.getByText('Betaland')).toBeInTheDocument();
    // Nothing further right that is a country: the cursor stays.
    await user.keyboard('{ArrowRight}');
    expect(cursorIds(container)).toEqual(['BBB']);

    await user.keyboard('{ArrowLeft}{Enter}');
    expect(onCountryClick).toHaveBeenCalledExactlyOnceWith('AAA', labelPointOf('AAA'));
  });

  it('lets the cursor move on a read-only map, but Enter does nothing', async () => {
    const user = userEvent.setup();
    const { container } = render(<WorldMap world={world} clickableIds={countryIds} />);
    map().focus();
    await user.keyboard('{ArrowRight}{Enter} ');
    expect(cursorIds(container)).toEqual(['AAA']);
  });

  it('answers when Enter is released, once, and only if it was pressed on the map', async () => {
    const user = userEvent.setup();
    const onCountryClick = vi.fn();
    render(<WorldMap world={world} clickableIds={countryIds} onCountryClick={onCountryClick} />);
    map().focus();
    await user.keyboard('{ArrowRight}');

    // Held down (with auto-repeat): nothing until it is released, then one answer.
    await user.keyboard('{Enter>3}');
    expect(onCountryClick).not.toHaveBeenCalled();
    await user.keyboard('{/Enter}');
    expect(onCountryClick).toHaveBeenCalledExactlyOnceWith('AAA', labelPointOf('AAA'));

    // A release whose press happened elsewhere (e.g. on "Next question") is ignored.
    fireEvent.keyUp(map(), { key: 'Enter' });
    fireEvent.keyUp(map(), { key: ' ' });
    expect(onCountryClick).toHaveBeenCalledTimes(1);
  });

  it('leaves browser shortcuts with Ctrl, Cmd or Alt alone', async () => {
    const user = userEvent.setup();
    const { container } = render(<WorldMap world={world} clickableIds={countryIds} />);
    map().focus();
    await user.keyboard('{Control>}+0{/Control}{Meta>}+{/Meta}{Alt>}{ArrowRight}{/Alt}');
    expect(view(container).k).toBe(1);
    expect(cursorIds(container)).toEqual([]);
  });

  it('does not bring back a remembered cursor that this map cannot click', async () => {
    const user = userEvent.setup();
    const first = render(<WorldMap world={world} clickableIds={countryIds} />);
    map().focus();
    await user.keyboard('{ArrowRight}{ArrowRight}');
    expect(cursorIds(first.container)).toEqual(['BBB']);
    first.unmount();

    const other = render(
      <WorldMap world={world} clickableIds={new Set(['AAA'])} initialView="return" />,
    );
    expect(cursorIds(other.container)).toEqual([]);
  });

  it('zooms with +, - and 0', async () => {
    const user = userEvent.setup();
    const { container } = render(<WorldMap world={world} clickableIds={countryIds} />);
    map().focus();
    await user.keyboard('++');
    expect(view(container).k).toBe(4);
    await user.keyboard('-');
    expect(view(container).k).toBe(2);
    await user.keyboard('0');
    expect(view(container).k).toBe(1);
  });
});
