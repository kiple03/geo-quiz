import { act, createEvent, fireEvent, render, screen } from '@testing-library/react';
import { saveMotionChoice } from '../../settings/motion';
import { fixtureWorld } from '../../test/fixtures';
import InsetMap from './InsetMap';

// jsdom lays nothing out: give every element a size, so the map is drawn.
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
    DOMRect.fromRect({ width: 400, height: 300 }),
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const figure = () => document.querySelector('figure')!;
const transform = () => document.querySelector('.inset-map-zoom')!.getAttribute('transform');
const answerPath = (kind: string) =>
  document.querySelector(`.inset-map-svg .inset-map-answer--${kind}`);

const props = {
  world: fixtureWorld,
  frame: undefined,
  centre: [0, 0] as [number, number],
  targetId: 'AAA',
  answer: undefined,
  caption: 'The world',
};

describe('InsetMap', () => {
  it('shows a globe while asking, never the answer, and no buttons', () => {
    render(<InsetMap {...props} capital={{ name: 'Alpha City', lonLat: [5, 5] }} />);
    expect(figure()).toHaveClass('inset-map--globe');
    expect(document.querySelector('[data-part="land"]')).toHaveAttribute('d');
    expect(document.querySelector('.inset-map-answer')).toBeNull();
    expect(document.querySelector('.inset-map-marks')).toBeNull();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(document.querySelector('figcaption')).toHaveTextContent('The world');
    // Decoration: the feedback sentence says it in words.
    for (const svg of document.querySelectorAll('figure > * svg')) {
      expect(svg).toHaveAttribute('aria-hidden', 'true');
    }
  });

  it('with animations off goes straight to the map of the answer, and back to the globe', () => {
    saveMotionChoice('off');
    const capital = { name: 'Alpha City', lonLat: [5, 5] as [number, number] };
    const { rerender } = render(<InsetMap {...props} capital={capital} />);
    rerender(<InsetMap {...props} capital={capital} answer="right" />);
    expect(figure()).toHaveClass('inset-map--flat');
    expect(transform()).toMatch(/scale\((?!1\))/);
    expect(answerPath('right')).not.toBeNull();
    expect(document.querySelector('.inset-map-capital-name')).toHaveTextContent('Alpha City');

    rerender(<InsetMap {...props} targetId="BBB" past={[{ id: 'AAA', correct: true }]} />);
    expect(figure()).toHaveClass('inset-map--globe');
    expect(document.querySelector('.inset-map-capital-name')).toBeNull();
  });

  it('marks the country picked by mistake, then only the missed one for later questions', () => {
    saveMotionChoice('off');
    const { rerender } = render(<InsetMap {...props} answer="wrong" pickedId="BBB" />);
    expect(answerPath('reveal')).not.toBeNull();
    expect(answerPath('picked')).not.toBeNull();

    rerender(<InsetMap {...props} targetId="CCC" past={[{ id: 'AAA', correct: false }]} />);
    expect(answerPath('past-wrong')).not.toBeNull();
    expect(
      document.querySelectorAll('.inset-map-svg [data-copy="0"] .inset-map-answer'),
    ).toHaveLength(1);
  });

  it('turns the globe to the answer first, then shows the flat map', () => {
    vi.useFakeTimers();
    saveMotionChoice('on');
    const { rerender } = render(<InsetMap {...props} />);
    rerender(<InsetMap {...props} answer="wrong" pickedId="BBB" />);
    expect(figure()).toHaveClass('inset-map--globe');
    // On the globe only the country picked: the answer comes after it.
    expect(document.querySelector('.inset-globe [data-mark="BBB"]')).not.toBeNull();
    expect(document.querySelector('.inset-globe [data-mark="AAA"]')).toBeNull();
    act(() => vi.advanceTimersByTime(1400));
    expect(figure()).toHaveClass('inset-map--flat');
  });

  it('gives the map to a player who takes hold of it, even while the globe turns', () => {
    vi.useFakeTimers();
    saveMotionChoice('on');
    const onExplore = vi.fn();
    const { rerender } = render(<InsetMap {...props} onExplore={onExplore} />);
    const turnWheel = () => {
      const event = createEvent.wheel(svg(), { deltaY: -100, clientX: 10, clientY: 10 });
      // Browsers always set it; jsdom's constructor refuses its own window.
      Object.defineProperty(event, 'view', { value: window });
      fireEvent(svg(), event);
    };
    const svg = () => document.querySelector('.inset-map-svg')!;
    // Not while asking.
    turnWheel();
    expect(onExplore).not.toHaveBeenCalled();

    rerender(<InsetMap {...props} answer="right" onExplore={onExplore} />);
    const before = transform();
    turnWheel();
    expect(onExplore).toHaveBeenCalled();
    expect(figure()).toHaveClass('inset-map--flat');
    const held = transform();
    expect(held).not.toBe(before);
    act(() => vi.advanceTimersByTime(5000));
    expect(transform()).toBe(held);
  });

  it('shows the flat map at once in a round that goes on by itself', () => {
    saveMotionChoice('on');
    const { rerender } = render(<InsetMap {...props} />);
    rerender(<InsetMap {...props} answer="right" quick />);
    expect(figure()).toHaveClass('inset-map--flat');
  });

  it('has zoom buttons once answered', () => {
    saveMotionChoice('off');
    const onExplore = vi.fn();
    render(<InsetMap {...props} answer="right" onExplore={onExplore} />);
    const before = transform();
    fireEvent.click(screen.getByRole('button', { name: 'Show the whole map' }));
    expect(transform()).not.toBe(before);
    expect(onExplore).toHaveBeenCalledOnce();
  });
});
