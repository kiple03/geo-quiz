import { act, fireEvent, render, screen } from '@testing-library/react';
import { saveMotionChoice } from '../../settings/motion';
import { fixtureWorld } from '../../test/fixtures';
import InsetMap from './InsetMap';

// In real time and in a file of its own: d3's clock doesn't follow fake timers, and stops
// for the rest of a file that used them.

const figure = () => document.querySelector('figure')!;
const transform = () => document.querySelector('.inset-map-zoom')!.getAttribute('transform');

const props = {
  world: fixtureWorld,
  frame: undefined,
  centre: [0, 0] as [number, number],
  targetId: 'AAA',
  answer: undefined,
  caption: 'The world',
};

describe('InsetMap, held by the player', () => {
  // jsdom lays nothing out: give every element a size, so the map is drawn.
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
      DOMRect.fromRect({ width: 400, height: 300 }),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('leaves the map alone once held, also in the pause on the country picked', async () => {
    saveMotionChoice('on');
    const wait = (ms: number) => act(() => new Promise((done) => setTimeout(done, ms)));
    const { rerender } = render(<InsetMap {...props} />);
    rerender(<InsetMap {...props} answer="wrong" pickedId="BBB" />);
    // Until the glide to the country picked has come to rest.
    const start = transform();
    let last = start;
    let still = 0;
    for (let i = 0; i < 300 && still < 4; i++) {
      await wait(20);
      const now = transform();
      const arrived = figure().classList.contains('inset-map--flat') && now !== start;
      still = arrived && now === last ? still + 1 : 0;
      last = now;
    }
    expect(still).toBe(4);
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    await wait(400);
    const held = transform();
    expect(held).not.toBe(last);
    await wait(700);
    expect(transform()).toBe(held);
  }, 15_000);
});
